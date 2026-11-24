-- IGST on challans and quotations (inter-state sales).
--
-- A business switches it on in Settings → Business ("Enable IGST"); then each
-- challan/quotation can use either CGST + SGST or a single IGST rate. When
-- IGST is used, CGST/SGST are saved as 0 (and vice versa).
--
-- Additive: new columns with defaults; existing rows are CGST/SGST as before.
ALTER TABLE tenants    ADD COLUMN IF NOT EXISTS enable_igst     BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE challans   ADD COLUMN IF NOT EXISTS igst_percentage NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE challans   ADD COLUMN IF NOT EXISTS igst_amount     NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS igst_percentage NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS igst_amount     NUMERIC NOT NULL DEFAULT 0;

COMMENT ON COLUMN tenants.enable_igst IS 'Show the IGST option on challans and quotations';
