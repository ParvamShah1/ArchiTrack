-- Per-tenant custom note printed at the bottom of documents (challan, walk-in receipt, quotation).
-- Each document type has its own visibility toggle. Note only renders when text is present AND its toggle is on.
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS receipt_notes TEXT;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS show_notes_on_challan BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS show_notes_on_walkin_receipt BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS show_notes_on_quotation BOOLEAN NOT NULL DEFAULT true;
