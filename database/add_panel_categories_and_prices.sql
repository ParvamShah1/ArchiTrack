-- Code to Code: per-tenant panel categories + sales/purchase price on every panel.
-- Additive only — existing panels keep working with NULL category and NULL prices.

-- Categories are configurable per tenant from Settings. Five defaults are seeded
-- for every tenant, but they are ordinary rows: the tenant can delete them.
CREATE TABLE IF NOT EXISTS panel_categories (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_panel_categories_tenant ON panel_categories(tenant_id, sort_order);

-- Case-insensitive uniqueness per tenant so "Acrylic" and "acrylic" can't both exist.
CREATE UNIQUE INDEX IF NOT EXISTS idx_panel_categories_tenant_name
  ON panel_categories(tenant_id, lower(name));

ALTER TABLE panel_categories ENABLE ROW LEVEL SECURITY;

-- Matches the hardened policy live on panels/creditors. Note that the older
-- database/code_to_code_schema.sql still shows a permissive
-- `auth.role() = 'authenticated'` policy — that file is stale; don't copy it.
DROP POLICY IF EXISTS "Allow all for authenticated users" ON panel_categories;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'panel_categories' AND policyname = 'Tenant isolation'
  ) THEN
    CREATE POLICY "Tenant isolation" ON panel_categories
      FOR ALL USING (tenant_id IN (SELECT get_user_tenant_ids()));
  END IF;
END $$;

-- New panel fields
ALTER TABLE panels ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES panel_categories(id) ON DELETE SET NULL;
ALTER TABLE panels ADD COLUMN IF NOT EXISTS sales_price NUMERIC(12,2);
ALTER TABLE panels ADD COLUMN IF NOT EXISTS purchase_price NUMERIC(12,2);

CREATE INDEX IF NOT EXISTS idx_panels_category ON panels(tenant_id, category_id);

-- Seed the defaults for every existing tenant (skips any already present).
-- Keep this list in sync with DEFAULT_PANEL_CATEGORIES in src/lib/constants.js,
-- which seeds newly onboarded tenants.
INSERT INTO panel_categories (tenant_id, name, sort_order)
SELECT t.id, d.name, d.sort_order
FROM tenants t
CROSS JOIN (VALUES
  ('Wooden Laminate', 0),
  ('Marble Laminate', 1),
  ('Solid Colour Laminate', 2),
  ('Floral Laminate', 3),
  ('Abstract Laminate', 4),
  ('Rustik Laminate', 5),
  ('Digital Laminate', 6)
) AS d(name, sort_order)
ON CONFLICT DO NOTHING;
