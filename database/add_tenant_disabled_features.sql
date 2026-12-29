-- Per-tenant feature switches, controlled by the super admin
-- (/admin/tenants/[id] → Features).
--
-- disabled_features lists the sections turned OFF for a business, e.g.
-- '{challans,code_to_code}'. Empty (the default) = everything on, so existing
-- tenants are unaffected. Keys: quotations, challans, sites, creditors,
-- purchases, code_to_code (see src/lib/features.js).
--
-- Additive: old app builds never read or write this column.
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS disabled_features TEXT[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN tenants.disabled_features IS 'Sections switched off for this tenant by the super admin (see src/lib/features.js)';

-- The "Tenant isolation" RLS policy lets any member update their tenant row,
-- so a member could otherwise switch features back on through the API. Only
-- the service role (admin panel) or a direct DB session may change this
-- column; changes from logged-in app users are silently ignored, which leaves
-- their other updates (branding, settings) working.
CREATE OR REPLACE FUNCTION protect_tenant_disabled_features()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.disabled_features IS DISTINCT FROM OLD.disabled_features
     AND coalesce(auth.role(), '') IN ('authenticated', 'anon') THEN
    NEW.disabled_features := OLD.disabled_features;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_tenant_disabled_features ON tenants;
CREATE TRIGGER protect_tenant_disabled_features
  BEFORE UPDATE ON tenants
  FOR EACH ROW EXECUTE FUNCTION protect_tenant_disabled_features();
