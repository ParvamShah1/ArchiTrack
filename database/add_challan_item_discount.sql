-- Per-item discount on challans / walk-in receipts, mirroring quotation_items.
-- discount_type: 'amount' (₹ off each unit) or 'percentage' (% off the rate). amount stores the post-discount total.
ALTER TABLE challan_items ADD COLUMN IF NOT EXISTS discount_type TEXT NOT NULL DEFAULT 'amount';
ALTER TABLE challan_items ADD COLUMN IF NOT EXISTS discount_value NUMERIC NOT NULL DEFAULT 0;
