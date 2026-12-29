-- Account activation: a super admin can deactivate a tenant, which locks its
-- members out of the app until it is re-activated.
--
-- Backward compatible on two fronts:
--   * DEFAULT true means every existing tenant stays active — no behaviour
--     change for anyone already using the app.
--   * The previously deployed app never reads this column, so it is unaffected
--     while the new version rolls out.
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- Deactivation is deliberately NOT enforced through get_user_tenant_ids():
-- the `tenants` RLS policy depends on that function, so filtering it there
-- would hide the tenant row itself and the app could no longer tell
-- "deactivated" apart from "not a member" — which is what drives the
-- account-inactive screen. Enforcement lives in middleware + dashboard layout.
