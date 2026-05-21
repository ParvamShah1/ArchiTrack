-- Parties table (laminate vendors/suppliers)
CREATE TABLE IF NOT EXISTS parties (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_parties_tenant ON parties(tenant_id);
CREATE INDEX IF NOT EXISTS idx_parties_name ON parties(tenant_id, name);

ALTER TABLE parties ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all for authenticated users" ON parties
  FOR ALL USING (auth.role() = 'authenticated');

-- Panels table (code-to-code mappings: shop code → company design code)
CREATE TABLE IF NOT EXISTS panels (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  panel_no TEXT NOT NULL,
  design_code TEXT NOT NULL,
  party_id UUID NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- panel_no must be unique per tenant
ALTER TABLE panels ADD CONSTRAINT panels_tenant_panel_no_unique UNIQUE (tenant_id, panel_no);

CREATE INDEX IF NOT EXISTS idx_panels_tenant ON panels(tenant_id);
CREATE INDEX IF NOT EXISTS idx_panels_panel_no ON panels(tenant_id, panel_no);
CREATE INDEX IF NOT EXISTS idx_panels_design_code ON panels(tenant_id, design_code);
CREATE INDEX IF NOT EXISTS idx_panels_party ON panels(party_id);

ALTER TABLE panels ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all for authenticated users" ON panels
  FOR ALL USING (auth.role() = 'authenticated');
