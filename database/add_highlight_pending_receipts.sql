-- Optional per-tenant setting: star walk-in receipts with payment pending on
-- the Challans page (advance paid above zero but below the total).
--
-- Additive and defaulted off: existing tenants see no change, and old app
-- builds ignore the column.
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS highlight_pending_receipts BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN tenants.highlight_pending_receipts IS 'When true, the Challans list stars walk-in receipts that are only partly paid';
