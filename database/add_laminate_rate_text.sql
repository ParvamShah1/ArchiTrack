-- Site laminate entries: free-text rate ("120/sqft", "1250 per sheet").
--
-- laminate_entries.rate stays a number (older app builds read it as one); the
-- app keeps filling it with the number part of what was typed. rate_text holds
-- exactly what was typed and is what the app shows and prints. If an older
-- build edits the numeric rate, the app notices rate_text no longer matches
-- and shows the number instead (see src/lib/laminate-rate.js).
--
-- Additive: new nullable column, nothing else changes.
ALTER TABLE laminate_entries ADD COLUMN IF NOT EXISTS rate_text TEXT;
COMMENT ON COLUMN laminate_entries.rate_text IS 'Rate exactly as typed, e.g. "120/sqft"; rate keeps its number part';
