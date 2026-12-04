-- Pending items (wholesale; shown for businesses with Purchase orders on).
--
-- A customer wants 50 sheets, 40 are in stock: the challan is made for 40 and
-- the other 10 are kept here as a pending line for that customer. When stock
-- arrives, a new challan is made from the pending line; that challan's line
-- points back at it (challan_items.pending_item_id), so what is still pending
-- is always  quantity − sum(delivered challan lines)  and stays right when a
-- challan is edited or deleted. Pending quantities can be put on the
-- supplier's purchase order.
--
-- Additive only: one new table and one new nullable column. Nothing existing
-- is changed.

CREATE TABLE IF NOT EXISTS pending_items (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id   UUID NOT NULL CONSTRAINT pending_items_customer_id_fkey REFERENCES customers(id) ON DELETE CASCADE,
  -- The challan that was short (NULL when added by hand or the challan is deleted)
  challan_id    UUID CONSTRAINT pending_items_challan_id_fkey REFERENCES challans(id) ON DELETE SET NULL,
  inventory_id  UUID CONSTRAINT pending_items_inventory_id_fkey REFERENCES inventory(id) ON DELETE SET NULL,
  product_key   TEXT NOT NULL,
  description   TEXT NOT NULL,
  quantity      NUMERIC NOT NULL CHECK (quantity > 0),
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'cancelled')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS pending_items_tenant_status_idx ON pending_items (tenant_id, status);
CREATE INDEX IF NOT EXISTS pending_items_customer_idx ON pending_items (customer_id);

ALTER TABLE pending_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Tenant isolation" ON pending_items;
CREATE POLICY "Tenant isolation" ON pending_items FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

-- A challan line that delivers (part of) a pending line
ALTER TABLE challan_items
  ADD COLUMN IF NOT EXISTS pending_item_id UUID
  CONSTRAINT challan_items_pending_item_id_fkey REFERENCES pending_items(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS challan_items_pending_item_idx ON challan_items (pending_item_id) WHERE pending_item_id IS NOT NULL;
