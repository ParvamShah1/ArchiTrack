-- Adds an optional salesperson name to sites, which auto-fills (editable) into
-- challans created for that site. Nullable so existing rows and sites without a
-- salesperson are unaffected; an empty salesperson is simply hidden on the challan.
ALTER TABLE sites ADD COLUMN IF NOT EXISTS salesperson TEXT;
ALTER TABLE challans ADD COLUMN IF NOT EXISTS salesperson TEXT;
