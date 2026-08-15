-- Whole-bill ("lumpsum") discount on challans and quotations, sitting alongside
-- transport / labour / GST. This is separate from challan_items.discount_value,
-- which is a per-line discount.
--
-- It is the LAST line on the bill, so it comes off the grand total AFTER charges
-- and tax. It does not change the GST base:
--   tax base = subtotal [+ transport + labour, when tax_includes_charges]
--   gross    = subtotal + transport + labour + cgst + sgst
--   total    = round(gross - lumpsum_discount)   -- discount clamped to [0, gross]
--
-- Additive and defaulted, so existing rows keep their current totals (0 discount).
ALTER TABLE challans   ADD COLUMN IF NOT EXISTS lumpsum_discount NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS lumpsum_discount NUMERIC(12,2) NOT NULL DEFAULT 0;

COMMENT ON COLUMN challans.lumpsum_discount   IS 'Flat rupee discount on the whole bill, applied to the subtotal before GST';
COMMENT ON COLUMN quotations.lumpsum_discount IS 'Flat rupee discount on the whole bill, applied to the subtotal before GST';
