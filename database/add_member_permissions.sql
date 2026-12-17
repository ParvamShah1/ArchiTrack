-- Per-staff access (Settings → Team → Access): the boxes the owner ticked or
-- unticked for one member, stored as the differences from that member's role
-- default — { "challans.delete": true, "customers.edit": false }. NULL (every
-- existing row) = the role's defaults, i.e. exactly what the member could do
-- before this column existed. See src/lib/permissions.js.
--
-- Additive: one nullable column and one trigger. Old app builds ignore both.

ALTER TABLE public.tenant_members ADD COLUMN IF NOT EXISTS permissions jsonb;

COMMENT ON COLUMN public.tenant_members.permissions IS 'Custom access for this member: differences from the role default (src/lib/permissions.js). NULL = role defaults.';

-- A member's role and access are only written server-side (service role),
-- after the app has checked that the caller is the business owner. A logged-in
-- user talking to the database directly cannot change either, on any row.
CREATE OR REPLACE FUNCTION public.protect_tenant_member_access()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF coalesce(auth.role(), '') IN ('authenticated', 'anon') THEN
    IF TG_OP = 'UPDATE' THEN
      NEW.role := OLD.role;
      NEW.permissions := OLD.permissions;
    ELSE
      NEW.permissions := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_tenant_member_access ON public.tenant_members;
CREATE TRIGGER trg_protect_tenant_member_access
  BEFORE INSERT OR UPDATE ON public.tenant_members
  FOR EACH ROW EXECUTE FUNCTION public.protect_tenant_member_access();
