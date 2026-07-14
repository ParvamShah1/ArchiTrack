-- Optional rate on laminate entries.
-- Additive + nullable: safe to run on the live database at any time.
ALTER TABLE laminate_entries ADD COLUMN IF NOT EXISTS rate numeric;
