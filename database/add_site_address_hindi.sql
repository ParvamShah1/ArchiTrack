-- Optional per-challan: show the site address transliterated to Hindi (Devanagari) on the printed challan.
-- The Hindi text is generated at save time (Roman -> Devanagari transliteration) and stored so
-- print/PDF need no network at render time. Falls back to the English address if conversion is empty.
ALTER TABLE challans ADD COLUMN IF NOT EXISTS site_address_hi TEXT;
ALTER TABLE challans ADD COLUMN IF NOT EXISTS site_address_in_hindi BOOLEAN NOT NULL DEFAULT false;
