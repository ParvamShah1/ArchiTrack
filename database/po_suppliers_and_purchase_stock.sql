-- Purchase orders, step 2 (wholesale): POs go to SUPPLIERS (creditors), and
-- receiving goods is recording a purchase bill whose lines are linked to stock.
--
--  * Supplier of an item: companies.supplier_id (override) or the product
--    type's supplier (product_types.supplier_id).
--  * One open draft per supplier (purchase_orders.creditor_id). Items with no
--    supplier share a "Supplier not set" draft (creditor_id NULL).
--  * purchase_items.inventory_id: a bill line linked to a stock item adds its
--    quantity to that inventory row (trigger below) — on insert, and reverses
--    it on delete — so editing (delete + re-insert) and deleting bills keep
--    stock right. purchase_items.po_item_id: the PO line it delivers; the
--    PO's received quantities and status follow.
--  * purchases.rates_pending: goods received before the rates were known.
--
-- Additive: new nullable columns, new functions, one trigger that only acts on
-- lines with inventory_id (none exist before this). The per-company draft
-- index from add_purchase_orders is replaced by a per-supplier one.

ALTER TABLE public.product_types ADD COLUMN IF NOT EXISTS supplier_id uuid REFERENCES public.creditors(id) ON DELETE SET NULL;
ALTER TABLE public.companies     ADD COLUMN IF NOT EXISTS supplier_id uuid REFERENCES public.creditors(id) ON DELETE SET NULL;

ALTER TABLE public.purchase_orders ADD COLUMN IF NOT EXISTS creditor_id uuid REFERENCES public.creditors(id) ON DELETE SET NULL;
ALTER TABLE public.purchase_orders ADD COLUMN IF NOT EXISTS creditor_name text NOT NULL DEFAULT '';

DROP INDEX IF EXISTS public.purchase_orders_one_draft;
CREATE UNIQUE INDEX IF NOT EXISTS purchase_orders_one_draft_per_supplier
  ON public.purchase_orders (tenant_id, creditor_id)
  WHERE status = 'draft' AND creditor_id IS NOT NULL;

ALTER TABLE public.purchases      ADD COLUMN IF NOT EXISTS po_id uuid REFERENCES public.purchase_orders(id) ON DELETE SET NULL;
ALTER TABLE public.purchases      ADD COLUMN IF NOT EXISTS rates_pending boolean NOT NULL DEFAULT false;
ALTER TABLE public.purchase_items ADD COLUMN IF NOT EXISTS inventory_id uuid REFERENCES public.inventory(id) ON DELETE SET NULL;
ALTER TABLE public.purchase_items ADD COLUMN IF NOT EXISTS po_item_id uuid REFERENCES public.purchase_order_items(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS purchases_po ON public.purchases (po_id) WHERE po_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS purchase_items_po_item ON public.purchase_items (po_item_id) WHERE po_item_id IS NOT NULL;

-- Supplier of a product: the company's own supplier, else its product type's.
CREATE OR REPLACE FUNCTION public.po_supplier_for(p_tenant uuid, p_company uuid, p_type text)
RETURNS uuid
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public
AS $$
  SELECT coalesce(
    (SELECT supplier_id FROM companies WHERE id = p_company AND tenant_id = p_tenant),
    (SELECT supplier_id FROM product_types WHERE tenant_id = p_tenant AND lower(trim(name)) = lower(trim(p_type)) LIMIT 1)
  )
$$;

-- The supplier's open draft (created if missing); NULL supplier = the shared
-- "Supplier not set" draft. Caller holds the po lock.
CREATE OR REPLACE FUNCTION public.po_supplier_draft(p_tenant uuid, p_creditor uuid, p_auto boolean)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE v_id uuid;
BEGIN
  SELECT id INTO v_id FROM purchase_orders
  WHERE tenant_id = p_tenant AND status = 'draft' AND creditor_id IS NOT DISTINCT FROM p_creditor
  ORDER BY created_at
  LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO purchase_orders (tenant_id, po_number, creditor_id, creditor_name, auto_created)
    VALUES (p_tenant, next_po_number(p_tenant), p_creditor,
            coalesce((SELECT name FROM creditors WHERE id = p_creditor AND tenant_id = p_tenant), ''), p_auto)
    RETURNING id INTO v_id;
  END IF;
  RETURN v_id;
END $$;

-- PO line name: company + grade + size + thickness (the product type is the
-- group heading on the PO and in the message).
CREATE OR REPLACE FUNCTION public.po_line_name(p_company uuid, p_grade text, p_measurement text, p_thickness text)
RETURNS text
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public
AS $$
  SELECT coalesce(nullif(concat_ws(' ',
    nullif(trim((SELECT name FROM companies WHERE id = p_company)), ''),
    nullif(trim(p_grade), ''), nullif(trim(p_measurement), ''), nullif(trim(p_thickness), '')), ''), 'Item')
$$;

-- Automatic fill, now per supplier.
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
    v_po := po_supplier_draft(p_tenant, po_supplier_for(p_tenant, a.company_id, a.product_type), p_auto);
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

-- Add an inventory item to a PO draft: p_po given = that draft, else the
-- item's supplier's draft. Returns the draft id.
CREATE OR REPLACE FUNCTION public.po_add_line(p_tenant uuid, p_inventory uuid, p_quantity numeric, p_po uuid DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  inv record;
  v_po uuid;
BEGIN
  IF p_quantity IS NULL OR p_quantity <= 0 OR p_quantity > 1000000 THEN
    RAISE EXCEPTION 'Quantity must be above 0';
  END IF;
  SELECT * INTO inv FROM inventory WHERE id = p_inventory AND tenant_id = p_tenant;
  IF NOT FOUND THEN RAISE EXCEPTION 'Item not found'; END IF;

  PERFORM pg_advisory_xact_lock(hashtext('po:' || p_tenant::text));
  IF p_po IS NOT NULL THEN
    SELECT id INTO v_po FROM purchase_orders WHERE id = p_po AND tenant_id = p_tenant AND status = 'draft';
    IF v_po IS NULL THEN RAISE EXCEPTION 'Only a draft PO can be changed'; END IF;
  ELSE
    v_po := po_supplier_draft(p_tenant, po_supplier_for(p_tenant, inv.company_id, inv.product_type), false);
  END IF;
  DELETE FROM po_skipped
  WHERE tenant_id = p_tenant
    AND product_key = item_product_key(inv.product_type, inv.company_id, inv.grade, inv.measurement, inv.thickness);
  INSERT INTO purchase_order_items (tenant_id, po_id, inventory_id, product_type, company_id, grade,
                                    measurement, thickness, description, quantity)
  VALUES (p_tenant, v_po, inv.id, inv.product_type, inv.company_id, inv.grade, inv.measurement, inv.thickness,
          po_line_name(inv.company_id, inv.grade, inv.measurement, inv.thickness), p_quantity)
  ON CONFLICT (po_id, product_key) DO UPDATE SET selected = true, quantity = EXCLUDED.quantity;
  UPDATE purchase_orders SET updated_at = now() WHERE id = v_po;
  RETURN v_po;
END $$;

-- Give a draft its supplier. If that supplier already has a draft, the lines
-- move into it (and this one is cancelled). Returns the resulting draft id.
CREATE OR REPLACE FUNCTION public.po_set_supplier(p_tenant uuid, p_po uuid, p_creditor uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_target uuid;
  v_name text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('po:' || p_tenant::text));
  PERFORM 1 FROM purchase_orders WHERE id = p_po AND tenant_id = p_tenant AND status = 'draft';
  IF NOT FOUND THEN RAISE EXCEPTION 'Only a draft PO can change supplier'; END IF;
  SELECT name INTO v_name FROM creditors WHERE id = p_creditor AND tenant_id = p_tenant;
  IF v_name IS NULL THEN RAISE EXCEPTION 'Supplier not found'; END IF;

  SELECT id INTO v_target FROM purchase_orders
  WHERE tenant_id = p_tenant AND status = 'draft' AND creditor_id = p_creditor AND id <> p_po
  LIMIT 1;
  IF v_target IS NULL THEN
    UPDATE purchase_orders SET creditor_id = p_creditor, creditor_name = v_name, updated_at = now() WHERE id = p_po;
    RETURN p_po;
  END IF;

  INSERT INTO purchase_order_items (tenant_id, po_id, inventory_id, product_type, company_id, grade,
                                    measurement, thickness, description, quantity, selected)
  SELECT tenant_id, v_target, inventory_id, product_type, company_id, grade, measurement, thickness,
         description, quantity, selected
  FROM purchase_order_items WHERE po_id = p_po
  ON CONFLICT (po_id, product_key) DO NOTHING;
  DELETE FROM purchase_order_items WHERE po_id = p_po;
  UPDATE purchase_orders SET status = 'cancelled', closed_at = now(), updated_at = now() WHERE id = p_po;
  UPDATE purchase_orders SET updated_at = now() WHERE id = v_target;
  RETURN v_target;
END $$;

-- A sent PO's status from its lines (closed / cancelled are left alone).
CREATE OR REPLACE FUNCTION public.po_refresh_status(p_po uuid)
RETURNS void
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_status text;
  v_new text;
BEGIN
  SELECT status INTO v_status FROM purchase_orders WHERE id = p_po;
  IF v_status IS NULL OR v_status NOT IN ('sent', 'partly_received', 'received') THEN RETURN; END IF;
  SELECT CASE
           WHEN NOT EXISTS (SELECT 1 FROM purchase_order_items WHERE po_id = p_po AND selected AND received < quantity) THEN 'received'
           WHEN EXISTS (SELECT 1 FROM purchase_order_items WHERE po_id = p_po AND received > 0) THEN 'partly_received'
           ELSE 'sent'
         END INTO v_new;
  IF v_new IS DISTINCT FROM v_status THEN
    UPDATE purchase_orders
    SET status = v_new, updated_at = now(), closed_at = CASE WHEN v_new = 'received' THEN now() ELSE NULL END
    WHERE id = p_po;
  END IF;
END $$;

-- Stock and PO follow purchase bill lines that are linked to stock.
CREATE OR REPLACE FUNCTION public.purchase_items_stock()
RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE v_po uuid;
BEGIN
  IF TG_OP IN ('DELETE', 'UPDATE') THEN
    -- an UPDATE only counts when the line itself changed quantity (FK
    -- "set null" updates after an item/PO line was deleted are ignored)
    IF TG_OP = 'DELETE' OR (NEW.inventory_id IS NOT DISTINCT FROM OLD.inventory_id
                            AND NEW.po_item_id IS NOT DISTINCT FROM OLD.po_item_id
                            AND NEW.quantity <> OLD.quantity) THEN
      IF OLD.inventory_id IS NOT NULL THEN
        UPDATE inventory SET quantity = quantity - OLD.quantity, updated_at = now() WHERE id = OLD.inventory_id;
      END IF;
      IF OLD.po_item_id IS NOT NULL THEN
        UPDATE purchase_order_items SET received = greatest(0, received - OLD.quantity)
        WHERE id = OLD.po_item_id RETURNING po_id INTO v_po;
        IF v_po IS NOT NULL THEN PERFORM po_refresh_status(v_po); END IF;
      END IF;
    ELSE
      RETURN NULL;
    END IF;
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    IF NEW.inventory_id IS NOT NULL THEN
      UPDATE inventory SET quantity = quantity + NEW.quantity, updated_at = now() WHERE id = NEW.inventory_id;
    END IF;
    IF NEW.po_item_id IS NOT NULL THEN
      UPDATE purchase_order_items SET received = received + NEW.quantity
      WHERE id = NEW.po_item_id RETURNING po_id INTO v_po;
      IF v_po IS NOT NULL THEN PERFORM po_refresh_status(v_po); END IF;
    END IF;
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS purchase_items_stock ON public.purchase_items;
CREATE TRIGGER purchase_items_stock
  AFTER INSERT OR UPDATE OR DELETE ON public.purchase_items
  FOR EACH ROW EXECUTE FUNCTION public.purchase_items_stock();

REVOKE EXECUTE ON FUNCTION public.po_supplier_for(uuid, uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.po_supplier_draft(uuid, uuid, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.po_line_name(uuid, text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.po_add_line(uuid, uuid, numeric, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.po_set_supplier(uuid, uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.po_refresh_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.po_supplier_for(uuid, uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.po_supplier_draft(uuid, uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.po_line_name(uuid, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.po_add_line(uuid, uuid, numeric, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.po_set_supplier(uuid, uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.po_refresh_status(uuid) TO authenticated, service_role;
