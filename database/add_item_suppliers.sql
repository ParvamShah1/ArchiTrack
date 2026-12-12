-- Purchase orders (wholesale): a supplier per ITEM, used before the company's
-- and the product type's supplier.
--
--   Supplier of an item = the item's own supplier (item_suppliers)
--                         else its company's (companies.supplier_id)
--                         else its product type's (product_types.supplier_id)
--
-- An item is the product (type + company + grade + size + thickness, the same
-- key as stock levels and item names), so one setting covers every warehouse.
--
-- Additive: one new table, one new function, and po_auto_fill / po_add_line
-- re-created with the new lookup (nothing else in them changes). With no rows
-- in item_suppliers every item gets the same supplier as before.

CREATE TABLE IF NOT EXISTS public.item_suppliers (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_type text NOT NULL,
  company_id   uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  grade        text,
  measurement  text,
  thickness    text,
  product_key  text GENERATED ALWAYS AS (public.item_product_key(product_type, company_id, grade, measurement, thickness)) STORED,
  creditor_id  uuid NOT NULL REFERENCES public.creditors(id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT item_suppliers_unique UNIQUE (tenant_id, product_key)
);
CREATE INDEX IF NOT EXISTS item_suppliers_creditor ON public.item_suppliers (creditor_id);

ALTER TABLE public.item_suppliers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Tenant isolation" ON public.item_suppliers;
CREATE POLICY "Tenant isolation" ON public.item_suppliers
  FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

COMMENT ON TABLE public.item_suppliers IS 'Supplier per product, before company/type supplier (feature purchase_orders)';

-- Supplier of one product: its own, else its company's, else its type's.
CREATE OR REPLACE FUNCTION public.po_item_supplier(p_tenant uuid, p_key text, p_company uuid, p_type text)
RETURNS uuid
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public
AS $$
  SELECT coalesce(
    (SELECT creditor_id FROM item_suppliers WHERE tenant_id = p_tenant AND product_key = p_key),
    po_supplier_for(p_tenant, p_company, p_type)
  )
$$;

CREATE OR REPLACE FUNCTION public.po_auto_fill(p_tenant uuid, p_auto boolean DEFAULT true)
RETURNS int
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  a record;
  v_po uuid;
  added int := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('po:' || p_tenant::text));

  DELETE FROM po_skipped s
  WHERE s.tenant_id = p_tenant
    AND NOT EXISTS (SELECT 1 FROM stock_alert_items(p_tenant) x WHERE x.product_key = s.product_key);

  FOR a IN
    SELECT x.* FROM stock_alert_items(p_tenant) x
    WHERE NOT EXISTS (SELECT 1 FROM po_skipped s WHERE s.tenant_id = p_tenant AND s.product_key = x.product_key)
      AND NOT po_item_open(p_tenant, x.product_key)
    ORDER BY x.product_type, x.real_name
  LOOP
    v_po := po_supplier_draft(p_tenant, po_item_supplier(p_tenant, a.product_key, a.company_id, a.product_type), p_auto);
    INSERT INTO purchase_order_items (tenant_id, po_id, inventory_id, product_type, company_id, grade,
                                      measurement, thickness, description, quantity)
    VALUES (p_tenant, v_po, a.inventory_id, a.product_type, a.company_id, a.grade, a.measurement, a.thickness,
            po_line_name(a.company_id, a.grade, a.measurement, a.thickness),
            greatest(1, ceil(a.low_level - greatest(a.quantity, 0))))
    ON CONFLICT (po_id, product_key) DO NOTHING;
    IF FOUND THEN added := added + 1; END IF;
  END LOOP;
  RETURN added;
END $$;

CREATE OR REPLACE FUNCTION public.po_add_line(p_tenant uuid, p_inventory uuid, p_quantity numeric, p_po uuid DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  inv record;
  v_po uuid;
  v_key text;
BEGIN
  IF p_quantity IS NULL OR p_quantity <= 0 OR p_quantity > 1000000 THEN
    RAISE EXCEPTION 'Quantity must be above 0';
  END IF;
  SELECT * INTO inv FROM inventory WHERE id = p_inventory AND tenant_id = p_tenant;
  IF NOT FOUND THEN RAISE EXCEPTION 'Item not found'; END IF;
  v_key := item_product_key(inv.product_type, inv.company_id, inv.grade, inv.measurement, inv.thickness);

  PERFORM pg_advisory_xact_lock(hashtext('po:' || p_tenant::text));
  IF p_po IS NOT NULL THEN
    SELECT id INTO v_po FROM purchase_orders WHERE id = p_po AND tenant_id = p_tenant AND status = 'draft';
    IF v_po IS NULL THEN RAISE EXCEPTION 'Only a draft PO can be changed'; END IF;
  ELSE
    v_po := po_supplier_draft(p_tenant, po_item_supplier(p_tenant, v_key, inv.company_id, inv.product_type), false);
  END IF;
  DELETE FROM po_skipped WHERE tenant_id = p_tenant AND product_key = v_key;
  INSERT INTO purchase_order_items (tenant_id, po_id, inventory_id, product_type, company_id, grade,
                                    measurement, thickness, description, quantity)
  VALUES (p_tenant, v_po, inv.id, inv.product_type, inv.company_id, inv.grade, inv.measurement, inv.thickness,
          po_line_name(inv.company_id, inv.grade, inv.measurement, inv.thickness), p_quantity)
  ON CONFLICT (po_id, product_key) DO UPDATE SET selected = true, quantity = EXCLUDED.quantity;
  UPDATE purchase_orders SET updated_at = now() WHERE id = v_po;
  RETURN v_po;
END $$;

REVOKE EXECUTE ON FUNCTION public.po_item_supplier(uuid, text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.po_item_supplier(uuid, text, uuid, text) TO authenticated, service_role;
