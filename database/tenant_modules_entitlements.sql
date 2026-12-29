-- Paid module entitlements. Unlike the self-service flags on `tenants`,
-- these are granted ONLY by a super-admin (service role): there is no
-- tenant-writable policy, so a tenant can never enable a paid module itself.
-- Applied to production on 2026-08-04.
CREATE TABLE IF NOT EXISTS tenant_modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  module text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  -- Not used any more: a module is on until a super-admin turns it off.
  expires_at timestamptz,
  granted_by text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, module)
);

CREATE INDEX IF NOT EXISTS idx_tenant_modules_tenant ON tenant_modules (tenant_id);

ALTER TABLE tenant_modules ENABLE ROW LEVEL SECURITY;

-- Read-only for members of the tenant (so the UI can show what they have).
-- No INSERT/UPDATE/DELETE policies exist → only the service role can write.
DROP POLICY IF EXISTS tenant_modules_select ON tenant_modules;
CREATE POLICY tenant_modules_select ON tenant_modules
  FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()));
