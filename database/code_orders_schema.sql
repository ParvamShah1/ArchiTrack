-- Order history for Code to Code orders
-- Items are snapshotted as JSONB so history survives panel/creditor edits or deletions.
CREATE TABLE IF NOT EXISTS code_orders (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  creditor_id UUID REFERENCES creditors(id) ON DELETE SET NULL,
  creditor_name TEXT NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_items INTEGER NOT NULL DEFAULT 0,
  total_quantity INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_code_orders_tenant ON code_orders(tenant_id);
CREATE INDEX IF NOT EXISTS idx_code_orders_tenant_created ON code_orders(tenant_id, created_at DESC);

ALTER TABLE code_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all for authenticated users" ON code_orders
  FOR ALL USING (auth.role() = 'authenticated');
