-- Mirror the challan_items sqft feature: allow per-item rate to be priced per square foot.
-- Area itself is not stored; it is derived from the measurement embedded in the description.
ALTER TABLE quotation_items ADD COLUMN IF NOT EXISTS rate_unit TEXT NOT NULL DEFAULT 'piece';
