-- Goods returns against a delivery challan (all tenants; part of Challans).
--
-- A customer sends back some of what a challan delivered. Each return is
-- tied to one challan and lists the lines that came back. The value of the
-- return is credited on the customer's ledger, and (optionally) the goods go
-- back into stock.
--
-- Return lines store a snapshot of the challan line (description, stock
-- item, rate after discount). challan_items rows are replaced whenever a
-- challan is edited, so lines are matched by (inventory_id, description,
-- rate) rather than by challan_items.id. The app refuses a challan edit that
-- would leave less on the challan than has already been returned.
--
-- Balances: customers.total_returned is kept in sync by a trigger, the same
-- way total_billed and total_paid are. Pending = billed − returned − paid.
--
-- Additive only: two new tables, one new column with default 0, one trigger.
-- Old app builds never read or write any of it.

-- 1. Returns ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS challan_returns (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  -- RESTRICT: a challan with returns can't be deleted until its returns are.
  challan_id      UUID NOT NULL CONSTRAINT challan_returns_challan_id_fkey REFERENCES challans(id) ON DELETE RESTRICT,
  -- Follows the challan's customer (kept in step by the app when a challan
  -- moves to another customer). NULL for plain walk-in receipts.
  customer_id     UUID CONSTRAINT challan_returns_customer_id_fkey REFERENCES customers(id) ON DELETE SET NULL,
  return_number   TEXT NOT NULL,
  return_date     DATE NOT NULL DEFAULT CURRENT_DATE,
  subtotal        NUMERIC(12,2) NOT NULL DEFAULT 0,
  cgst_amount     NUMERIC(12,2) NOT NULL DEFAULT 0,
  sgst_amount     NUMERIC(12,2) NOT NULL DEFAULT 0,
  igst_amount     NUMERIC(12,2) NOT NULL DEFAULT 0,
  -- Credited to the customer (rounded to the rupee, like challan totals)
  total_amount    NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  -- Whether the returned goods were put back into stock
  restocked       BOOLEAN NOT NULL DEFAULT true,
  reason          TEXT,
  created_by      UUID,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT challan_returns_number_unique UNIQUE (tenant_id, return_number)
);
CREATE INDEX IF NOT EXISTS challan_returns_challan_idx  ON challan_returns (challan_id);
CREATE INDEX IF NOT EXISTS challan_returns_customer_idx ON challan_returns (customer_id, return_date);
CREATE INDEX IF NOT EXISTS challan_returns_tenant_idx   ON challan_returns (tenant_id, return_date DESC);

ALTER TABLE challan_returns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Tenant isolation" ON challan_returns;
CREATE POLICY "Tenant isolation" ON challan_returns FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

-- 2. Return lines ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS challan_return_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  return_id       UUID NOT NULL CONSTRAINT challan_return_items_return_id_fkey REFERENCES challan_returns(id) ON DELETE CASCADE,
  inventory_id    UUID CONSTRAINT challan_return_items_inventory_id_fkey REFERENCES inventory(id) ON DELETE SET NULL,
  description     TEXT NOT NULL,
  quantity        NUMERIC NOT NULL CHECK (quantity > 0),
  -- Per-unit value credited: the challan line's amount ÷ its quantity, so
  -- line discounts and sq.ft / sq.mtr pricing are already applied.
  rate            NUMERIC(12,4) NOT NULL DEFAULT 0,
  amount          NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS challan_return_items_return_idx ON challan_return_items (return_id);

ALTER TABLE challan_return_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Tenant isolation" ON challan_return_items;
CREATE POLICY "Tenant isolation" ON challan_return_items FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

-- 3. Customer balance -------------------------------------------------------
ALTER TABLE customers ADD COLUMN IF NOT EXISTS total_returned NUMERIC NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION sync_customer_returned()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.customer_id IS NOT NULL THEN
    UPDATE customers SET total_returned = total_returned - COALESCE(OLD.total_amount, 0)
    WHERE id = OLD.customer_id;
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.customer_id IS NOT NULL THEN
    UPDATE customers SET total_returned = total_returned + COALESCE(NEW.total_amount, 0)
    WHERE id = NEW.customer_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_challan_returns_sync_returned ON challan_returns;
CREATE TRIGGER trg_challan_returns_sync_returned
  AFTER INSERT OR UPDATE OR DELETE ON challan_returns
  FOR EACH ROW EXECUTE FUNCTION sync_customer_returned();
