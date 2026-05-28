-- Performance indexes for multi-tenant query patterns.
-- Already applied to remote via Supabase MCP (migration: performance_indexes).
-- Kept here for version control. Use CREATE INDEX CONCURRENTLY if reapplying on a large prod copy.

-- Multi-tenant composite indexes
CREATE INDEX IF NOT EXISTS idx_challans_tenant_date
  ON challans(tenant_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_challans_tenant_created
  ON challans(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_tenant_date
  ON payments(tenant_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_tenant_type
  ON inventory(tenant_id, product_type);
CREATE INDEX IF NOT EXISTS idx_customers_tenant_name
  ON customers(tenant_id, name);
CREATE INDEX IF NOT EXISTS idx_sites_tenant
  ON sites(tenant_id);
CREATE INDEX IF NOT EXISTS idx_laminate_entries_tenant_date
  ON laminate_entries(tenant_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_companies_tenant
  ON companies(tenant_id);
CREATE INDEX IF NOT EXISTS idx_companies_tenant_type
  ON companies(tenant_id, product_type);

-- Missing foreign key indexes
CREATE INDEX IF NOT EXISTS idx_challan_items_inventory
  ON challan_items(inventory_id);
CREATE INDEX IF NOT EXISTS idx_laminate_entries_site_date
  ON laminate_entries(site_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_sites_customer_created
  ON sites(customer_id, created_at DESC);

-- RLS / auth helpers (called on every authenticated request)
CREATE INDEX IF NOT EXISTS idx_tenant_members_user
  ON tenant_members(user_id);
CREATE INDEX IF NOT EXISTS idx_tenant_members_tenant_user
  ON tenant_members(tenant_id, user_id);

-- Product config lookup
CREATE INDEX IF NOT EXISTS idx_product_config_tenant_type
  ON product_config(tenant_id, product_type);
