-- Opt-in "Disc. Rate" column on printed challans and quotations: the per-unit
-- rate after the line discount, shown next to the existing Disc. column.
-- Toggled per document from the create/edit form.
--
-- Additive and defaulted to off, so existing documents print exactly as before.
ALTER TABLE challans   ADD COLUMN IF NOT EXISTS show_discounted_rate BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS show_discounted_rate BOOLEAN NOT NULL DEFAULT false;
