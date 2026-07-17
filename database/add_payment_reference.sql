-- Optional payment reference: a payment can be recorded on account (both
-- columns NULL — unchanged behavior), against a specific challan, or against
-- a specific site. Additive + nullable: safe to run on the live database.
ALTER TABLE payments ADD COLUMN IF NOT EXISTS challan_id uuid REFERENCES challans(id) ON DELETE SET NULL;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS site_id uuid REFERENCES sites(id) ON DELETE SET NULL;

-- A payment can reference multiple challans; challan_id stays in sync with
-- the first selection for backward compatibility.
ALTER TABLE payments ADD COLUMN IF NOT EXISTS challan_ids uuid[];
