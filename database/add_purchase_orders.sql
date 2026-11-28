-- Purchase orders (optional per-tenant feature 'purchase_orders', switched on
-- by the super admin). A PO goes to a FACTORY (the company / brand of the
-- items), is sent like a code-to-code order (WhatsApp message to the factory's
-- group), and goods are received against it — received quantities go straight
-- into inventory.
--
--   draft → sent → partly_received → received
--                └→ closed (rest not coming)      draft/sent → cancelled
--
-- One open draft per factory. Draft lines are a checklist (`selected`); on
-- send, unticked lines are dropped and remembered in po_skipped so the
-- automatic fill doesn't add them back until the item has been restocked.
--
-- Additive: new tables/functions and one new tenants column (default false).

ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS po_auto_create boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  po_number     text NOT NULL,
  company_id    uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  company_name  text NOT NULL DEFAULT '',
  status        text NOT NULL DEFAULT 'draft'
                CHECK (status IN ('draft', 'sent', 'partly_received', 'received', 'closed', 'cancelled')),
  notes         text CHECK (notes IS NULL OR length(notes) <= 1000),
  auto_created  boolean NOT NULL DEFAULT false,
  sent_at       timestamptz,
  closed_at     timestamptz,
  created_by    uuid DEFAULT auth.uid(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT purchase_orders_number_unique UNIQUE (tenant_id, po_number)
);

-- One open draft per factory (items with no company share one draft)
CREATE UNIQUE INDEX IF NOT EXISTS purchase_orders_one_draft
  ON public.purchase_orders (tenant_id, coalesce(company_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE status = 'draft';
CREATE INDEX IF NOT EXISTS purchase_orders_tenant_status ON public.purchase_orders (tenant_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.purchase_order_items (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  po_id         uuid NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  inventory_id  uuid REFERENCES public.inventory(id) ON DELETE SET NULL,
  product_type  text NOT NULL,
  company_id    uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  grade         text,
  measurement   text,
  thickness     text,
  product_key   text GENERATED ALWAYS AS (public.item_product_key(product_type, company_id, grade, measurement, thickness)) STORED,
  description   text NOT NULL,
  quantity      numeric(12,2) NOT NULL CHECK (quantity > 0 AND quantity <= 1000000),
  received      numeric(12,2) NOT NULL DEFAULT 0 CHECK (received >= 0),
  selected      boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT purchase_order_items_unique UNIQUE (po_id, product_key)
);
CREATE INDEX IF NOT EXISTS purchase_order_items_tenant_key ON public.purchase_order_items (tenant_id, product_key);

CREATE TABLE IF NOT EXISTS public.purchase_order_receipts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  po_id         uuid NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  item_id       uuid NOT NULL REFERENCES public.purchase_order_items(id) ON DELETE CASCADE,
  warehouse_id  uuid REFERENCES public.warehouses(id) ON DELETE SET NULL,
  quantity      numeric(12,2) NOT NULL CHECK (quantity > 0),
  received_by   uuid DEFAULT auth.uid(),
  received_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS purchase_order_receipts_po ON public.purchase_order_receipts (po_id);

-- Items left out of a PO on purpose; forgotten once the item is restocked
CREATE TABLE IF NOT EXISTS public.po_skipped (
  tenant_id     uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key   text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, product_key)
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['purchase_orders', 'purchase_order_items', 'purchase_order_receipts', 'po_skipped'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "Tenant isolation" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Tenant isolation" ON public.%I FOR ALL TO authenticated
                    USING (tenant_id IN (SELECT get_user_tenant_ids()))
                    WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()))', t);
  END LOOP;
END $$;

COMMENT ON TABLE public.purchase_orders IS 'Purchase orders to factories (feature purchase_orders)';

-- Next PO number for a business: PO-0001, PO-0002, … (race-safe per tenant)
CREATE OR REPLACE FUNCTION public.next_po_number(p_tenant uuid)
RETURNS text
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE n int;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('po_number:' || p_tenant::text));
  SELECT coalesce(max((substring(po_number FROM '^PO-(\d+)$'))::int), 0) + 1 INTO n
  FROM purchase_orders WHERE tenant_id = p_tenant;
  RETURN 'PO-' || lpad(n::text, 4, '0');
END $$;

-- The factory's open draft (created if missing). Caller holds the po lock.
CREATE OR REPLACE FUNCTION public.po_draft_for(p_tenant uuid, p_company uuid, p_auto boolean)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE v_id uuid;
BEGIN
  SELECT id INTO v_id FROM purchase_orders
  WHERE tenant_id = p_tenant AND status = 'draft' AND company_id IS NOT DISTINCT FROM p_company
  LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO purchase_orders (tenant_id, po_number, company_id, company_name, auto_created)
    VALUES (p_tenant, next_po_number(p_tenant), p_company,
            coalesce((SELECT name FROM companies WHERE id = p_company), ''), p_auto)
    RETURNING id INTO v_id;
  END IF;
  RETURN v_id;
END $$;

-- Is this product already on an open PO (a draft, or a sent PO still pending)?
CREATE OR REPLACE FUNCTION public.po_item_open(p_tenant uuid, p_key text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM purchase_order_items it
    JOIN purchase_orders po ON po.id = it.po_id
    WHERE it.tenant_id = p_tenant AND it.product_key = p_key
      AND (po.status = 'draft' OR (po.status IN ('sent', 'partly_received') AND it.received < it.quantity))
  )
$$;

-- Put every out-of-stock / low-stock item that isn't on an open PO (and wasn't
-- skipped) into its factory's draft, with the shortfall as the quantity.
-- Safe to run any number of times. Returns how many lines were added.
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

  -- skipped items that are back in stock are forgotten
  DELETE FROM po_skipped s
  WHERE s.tenant_id = p_tenant
    AND NOT EXISTS (SELECT 1 FROM stock_alert_items(p_tenant) x WHERE x.product_key = s.product_key);

  FOR a IN
    SELECT x.* FROM stock_alert_items(p_tenant) x
    WHERE NOT EXISTS (SELECT 1 FROM po_skipped s WHERE s.tenant_id = p_tenant AND s.product_key = x.product_key)
      AND NOT po_item_open(p_tenant, x.product_key)
    ORDER BY x.company_id, x.real_name
  LOOP
    v_po := po_draft_for(p_tenant, a.company_id, p_auto);
    INSERT INTO purchase_order_items (tenant_id, po_id, inventory_id, product_type, company_id, grade,
                                      measurement, thickness, description, quantity)
    VALUES (p_tenant, v_po, a.inventory_id, a.product_type, a.company_id, a.grade, a.measurement, a.thickness,
            concat_ws(' ', nullif(trim(a.product_type), ''), nullif(trim(a.grade), ''),
                      nullif(trim(a.measurement), ''), nullif(trim(a.thickness), '')),
            greatest(1, ceil(a.low_level - greatest(a.quantity, 0))))
    ON CONFLICT (po_id, product_key) DO NOTHING;
    IF FOUND THEN added := added + 1; END IF;
  END LOOP;
  RETURN added;
END $$;

-- Add one inventory item to its factory's draft (or raise its quantity there).
-- Returns the draft's id.
CREATE OR REPLACE FUNCTION public.po_add_item(p_tenant uuid, p_inventory uuid, p_quantity numeric)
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
  v_po := po_draft_for(p_tenant, inv.company_id, false);
  DELETE FROM po_skipped
  WHERE tenant_id = p_tenant
    AND product_key = item_product_key(inv.product_type, inv.company_id, inv.grade, inv.measurement, inv.thickness);
  INSERT INTO purchase_order_items (tenant_id, po_id, inventory_id, product_type, company_id, grade,
                                    measurement, thickness, description, quantity)
  VALUES (p_tenant, v_po, inv.id, inv.product_type, inv.company_id, inv.grade, inv.measurement, inv.thickness,
          concat_ws(' ', nullif(trim(inv.product_type), ''), nullif(trim(inv.grade), ''),
                    nullif(trim(inv.measurement), ''), nullif(trim(inv.thickness), '')),
          p_quantity)
  ON CONFLICT (po_id, product_key) DO UPDATE SET selected = true;
  UPDATE purchase_orders SET updated_at = now() WHERE id = v_po;
  RETURN v_po;
END $$;

-- Goods arrived: p_lines = [{ "item_id": uuid, "quantity": number }, …].
-- Adds each quantity to the item's stock in p_warehouse (default warehouse if
-- null; the inventory row is created if that warehouse has none), logs it,
-- and moves the PO to partly_received / received.
CREATE OR REPLACE FUNCTION public.po_receive(p_tenant uuid, p_po uuid, p_lines jsonb, p_warehouse uuid DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  po record;
  ln jsonb;
  it record;
  q numeric;
  v_wh uuid;
  v_default uuid;
  v_inv uuid;
  n int := 0;
  v_status text;
BEGIN
  SELECT * INTO po FROM purchase_orders WHERE id = p_po AND tenant_id = p_tenant FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Purchase order not found'; END IF;
  IF po.status NOT IN ('sent', 'partly_received') THEN
    RAISE EXCEPTION 'Goods can only be received on a sent purchase order';
  END IF;

  SELECT id INTO v_default FROM warehouses WHERE tenant_id = p_tenant ORDER BY is_default DESC, sort_order, created_at LIMIT 1;
  v_wh := coalesce((SELECT id FROM warehouses WHERE id = p_warehouse AND tenant_id = p_tenant), v_default);
  IF v_wh IS NULL THEN RAISE EXCEPTION 'No warehouse found'; END IF;

  FOR ln IN SELECT * FROM jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) LOOP
    q := (ln->>'quantity')::numeric;
    IF q IS NULL OR q <= 0 THEN CONTINUE; END IF;
    IF q > 1000000 THEN RAISE EXCEPTION 'Quantity too large'; END IF;
    SELECT * INTO it FROM purchase_order_items
    WHERE id = (ln->>'item_id')::uuid AND po_id = p_po AND tenant_id = p_tenant AND selected
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Line not found on this purchase order'; END IF;

    SELECT id INTO v_inv FROM inventory
    WHERE tenant_id = p_tenant
      AND (warehouse_id = v_wh OR (warehouse_id IS NULL AND v_wh = v_default))
      AND item_product_key(product_type, company_id, grade, measurement, thickness) = it.product_key
    ORDER BY created_at
    LIMIT 1
    FOR UPDATE;
    IF v_inv IS NULL THEN
      INSERT INTO inventory (tenant_id, product_type, company_id, grade, measurement, thickness, quantity, warehouse_id)
      VALUES (p_tenant, it.product_type, it.company_id, it.grade, it.measurement, it.thickness, q, v_wh);
    ELSE
      UPDATE inventory SET quantity = quantity + q, updated_at = now() WHERE id = v_inv;
    END IF;

    UPDATE purchase_order_items SET received = received + q WHERE id = it.id;
    INSERT INTO purchase_order_receipts (tenant_id, po_id, item_id, warehouse_id, quantity)
    VALUES (p_tenant, p_po, it.id, v_wh, q);
    n := n + 1;
  END LOOP;

  IF n = 0 THEN RAISE EXCEPTION 'Enter the quantity received on at least one line'; END IF;

  v_status := CASE WHEN EXISTS (
    SELECT 1 FROM purchase_order_items WHERE po_id = p_po AND selected AND received < quantity
  ) THEN 'partly_received' ELSE 'received' END;
  UPDATE purchase_orders
  SET status = v_status, updated_at = now(), closed_at = CASE WHEN v_status = 'received' THEN now() ELSE NULL END
  WHERE id = p_po;
  RETURN v_status;
END $$;

REVOKE EXECUTE ON FUNCTION public.next_po_number(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.po_draft_for(uuid, uuid, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.po_item_open(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.po_auto_fill(uuid, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.po_add_item(uuid, uuid, numeric) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.po_receive(uuid, uuid, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.next_po_number(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.po_draft_for(uuid, uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.po_item_open(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.po_auto_fill(uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.po_add_item(uuid, uuid, numeric) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.po_receive(uuid, uuid, jsonb, uuid) TO authenticated, service_role;
