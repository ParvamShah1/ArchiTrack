-- Optional per-tenant feature: save walk-in buyers as customers.
--
-- When tenants.save_walkin_customers is on, a walk-in receipt is linked to a
-- customer row (an existing one picked from the suggestions or matched by
-- phone, otherwise a new one flagged is_walkin). Because walk-ins pay at the
-- counter, the app also records a linked payment for the full receipt amount
-- (challans.linked_payment_id), so the customer's balance stays at zero.
--
-- Additive and defaulted: existing tenants keep the old behaviour (feature
-- off) and existing customers are not walk-ins. Old app builds ignore both
-- columns.
ALTER TABLE tenants   ADD COLUMN IF NOT EXISTS save_walkin_customers BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS is_walkin             BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN tenants.save_walkin_customers IS 'When true, walk-in receipts are linked to (or create) a customer record';
COMMENT ON COLUMN customers.is_walkin           IS 'Customer was created automatically from a walk-in receipt';
