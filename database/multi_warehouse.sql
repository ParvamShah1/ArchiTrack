-- Multi-warehouse support.
-- Applied to production on 2026-09-02.
--
-- Backward compatible with the previously deployed app, which knows nothing
-- about warehouses:
--   * inventory.warehouse_id stays NULLABLE; a BEFORE INSERT trigger fills in
--     the tenant's default warehouse, so old-app inserts (company creation,
--     initialize button) keep working and land in the default warehouse.
--   * Every existing tenant gets one default warehouse ("Main") and every
--     existing inventory row is backfilled to it, so nothing moves.
--   * The four partial unique indexes on inventory are replaced by versions
--     that include warehouse_id. The new ones are created BEFORE the old ones
--     are dropped, so duplicate protection never lapses.
--   * challan_items / quotation_items are untouched: a line's warehouse is
--     derived from the inventory row it points at.

-- 1. Warehouses ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS warehouses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  address text,
  is_default boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_warehouses_tenant ON warehouses (tenant_id);
-- At most one default per tenant
CREATE UNIQUE INDEX IF NOT EXISTS idx_warehouses_one_default ON warehouses (tenant_id) WHERE is_default;

ALTER TABLE warehouses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Tenant isolation" ON warehouses;
CREATE POLICY "Tenant isolation" ON warehouses FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

-- One default warehouse for every tenant that has none yet
INSERT INTO warehouses (tenant_id, name, is_default)
SELECT t.id, 'Main', true
FROM tenants t
WHERE NOT EXISTS (SELECT 1 FROM warehouses w WHERE w.tenant_id = t.id);

-- 2. inventory.warehouse_id ------------------------------------------------
ALTER TABLE inventory ADD COLUMN IF NOT EXISTS warehouse_id uuid
  REFERENCES warehouses(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_inventory_warehouse ON inventory (warehouse_id);

UPDATE inventory i
SET warehouse_id = w.id
FROM warehouses w
WHERE w.tenant_id = i.tenant_id AND w.is_default AND i.warehouse_id IS NULL;

-- Trigger: any insert that doesn't name a warehouse goes to the tenant's
-- default (creating "Main" if the tenant somehow has none, e.g. onboarded via
-- an older deployment). SECURITY DEFINER so it can read/insert warehouses
-- regardless of the caller's RLS context.
CREATE OR REPLACE FUNCTION inventory_set_default_warehouse()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  wid uuid;
BEGIN
  IF NEW.warehouse_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  SELECT id INTO wid FROM warehouses
  WHERE tenant_id = NEW.tenant_id AND is_default
  LIMIT 1;

  IF wid IS NULL THEN
    SELECT id INTO wid FROM warehouses
    WHERE tenant_id = NEW.tenant_id
    ORDER BY sort_order, created_at
    LIMIT 1;
  END IF;

  IF wid IS NULL THEN
    INSERT INTO warehouses (tenant_id, name, is_default)
    VALUES (NEW.tenant_id, 'Main', true)
    RETURNING id INTO wid;
  END IF;

  NEW.warehouse_id := wid;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_inventory_default_warehouse ON inventory;
CREATE TRIGGER trg_inventory_default_warehouse
  BEFORE INSERT ON inventory
  FOR EACH ROW EXECUTE FUNCTION inventory_set_default_warehouse();

-- 3. Unique indexes: add warehouse_id ---------------------------------------
-- New first, then drop old, so protection never lapses.
CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_unique_plywood_wh
  ON inventory (tenant_id, product_type, company_id, warehouse_id, measurement, thickness)
  WHERE product_type = 'Plywood';
CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_unique_board_wh
  ON inventory (tenant_id, product_type, company_id, warehouse_id, measurement, thickness)
  WHERE product_type = 'Board';
CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_unique_mdf_wh
  ON inventory (tenant_id, product_type, company_id, warehouse_id, grade, thickness)
  NULLS NOT DISTINCT
  WHERE product_type = 'MDF';
CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_unique_flexi_wh
  ON inventory (tenant_id, product_type, company_id, warehouse_id, grade, thickness)
  NULLS NOT DISTINCT
  WHERE product_type = 'Flexi';

DROP INDEX IF EXISTS idx_inventory_unique_plywood;
DROP INDEX IF EXISTS idx_inventory_unique_board;
DROP INDEX IF EXISTS idx_inventory_unique_mdf;
DROP INDEX IF EXISTS idx_inventory_unique_flexi;

-- 4. Stock transfer log ----------------------------------------------------
CREATE TABLE IF NOT EXISTS stock_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  from_warehouse_id uuid REFERENCES warehouses(id) ON DELETE SET NULL,
  to_warehouse_id uuid REFERENCES warehouses(id) ON DELETE SET NULL,
  product_type text NOT NULL,
  company_id uuid REFERENCES companies(id) ON DELETE SET NULL,
  company_name text,
  grade text,
  measurement text,
  thickness text,
  quantity integer NOT NULL CHECK (quantity > 0),
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_stock_transfers_tenant ON stock_transfers (tenant_id, created_at DESC);

ALTER TABLE stock_transfers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Tenant isolation" ON stock_transfers;
CREATE POLICY "Tenant isolation" ON stock_transfers FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

-- Rollback (if ever needed):
--   DROP TRIGGER trg_inventory_default_warehouse ON inventory;
--   DROP FUNCTION inventory_set_default_warehouse();
--   recreate the four old idx_inventory_unique_* indexes (same columns minus warehouse_id);
--   DROP INDEX idx_inventory_unique_*_wh;
--   ALTER TABLE inventory DROP COLUMN warehouse_id;
--   DROP TABLE stock_transfers; DROP TABLE warehouses;
