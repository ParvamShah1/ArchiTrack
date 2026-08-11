-- Accounting-module customer details (GST party info). All nullable so every
-- existing customer stays valid; required only when is_accounting is true,
-- enforced in the server action.
-- Applied to production on 2026-08-07.
ALTER TABLE customers ADD COLUMN IF NOT EXISTS is_accounting boolean NOT NULL DEFAULT false;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS firm_name text;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS gstin text;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS pan text;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS address_line1 text;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS address_line2 text;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS state text;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS state_code text;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS pincode text;
