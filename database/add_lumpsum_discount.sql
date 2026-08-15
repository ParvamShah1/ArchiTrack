-- Whole-bill ("lumpsum") discount on challans and quotations, sitting alongside
-- transport / labour / GST. This is separate from challan_items.discount_value,
-- which is a per-line discount.
--
-- The discount reduces the subtotal BEFORE tax, so it also lowers the GST base:
--   taxable   = max(0, subtotal - lumpsum_discount)
--   tax base  = taxable [+ transport + labour, when tax_includes_charges]
--   total     = round(taxable + transport + labour + cgst + sgst)
--
-- Additive and defaulted, so existing rows keep their current totals (0 discount).
ALTER TABLE challans   ADD COLUMN IF NOT EXISTS lumpsum_discount NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS lumpsum_discount NUMERIC(12,2) NOT NULL DEFAULT 0;

COMMENT ON COLUMN challans.lumpsum_discount   IS 'Flat rupee discount on the whole bill, applied to the subtotal before GST';
COMMENT ON COLUMN quotations.lumpsum_discount IS 'Flat rupee discount on the whole bill, applied to the subtotal before GST';
