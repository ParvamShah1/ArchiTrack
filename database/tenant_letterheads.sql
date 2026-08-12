-- Alternate print headers ("letterheads") for a tenant that trades under more
-- than one shop name. Blank fields fall back to the tenant's own details, so a
-- letterhead can override just the name if that's all that differs.
-- Applied to production on 2026-08-12.
CREATE TABLE IF NOT EXISTS tenant_letterheads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  label text NOT NULL,              -- what the dropdown shows
  business_name text NOT NULL,      -- printed shop name
  address text,
  phone text,
  gstin text,
  is_default boolean NOT NULL DEFAULT false,
  -- Logo control:
  --   show_logo = false           -> print no logo at all
  --   show_logo = true, url NULL  -> inherit the tenant's logo
  --   show_logo = true, url set   -> that letterhead's own logo
  show_logo boolean NOT NULL DEFAULT true,
  logo_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tenant_letterheads_tenant ON tenant_letterheads (tenant_id);
ALTER TABLE tenant_letterheads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_letterheads_all ON tenant_letterheads;
CREATE POLICY tenant_letterheads_all ON tenant_letterheads FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

-- Which letterhead a challan prints under (NULL = the tenant's own details)
ALTER TABLE challans ADD COLUMN IF NOT EXISTS letterhead_id uuid
  REFERENCES tenant_letterheads(id) ON DELETE SET NULL;
