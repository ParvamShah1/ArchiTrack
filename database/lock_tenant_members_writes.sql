-- Team records (tenant_members) are written only server-side, with the service
-- role, after the app has checked who is asking: onboarding, Settings → Team
-- (owner) and the super admin screens. The old policies also let any logged-in
-- user write the table directly:
--   - INSERT a membership for themselves in ANY business (user_id = auth.uid())
--   - UPDATE or DELETE any membership in their own business (e.g. the owner's)
-- Nothing in the app uses those, so they are removed. With RLS on and no
-- policy for a command, logged-in users simply cannot run it; the service role
-- bypasses RLS and is unaffected. Reading your own memberships stays
-- ("Users can read own memberships").

DROP POLICY IF EXISTS "Tenant members write" ON public.tenant_members;
DROP POLICY IF EXISTS "Tenant members update" ON public.tenant_members;
DROP POLICY IF EXISTS "Tenant members delete" ON public.tenant_members;
