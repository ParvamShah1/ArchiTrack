-- Optional per-line photos on quotations.
-- Applied to production on 2026-09-03.
--
-- Additive + nullable/defaulted, so the previously deployed app (which never
-- sends these columns) keeps working unchanged:
--   * quotations.include_photos  — the per-quotation "Include photos" tick
--   * quotation_items.photo_path — storage path in the laminate-photos bucket;
--     either a site laminate photo (shared reference, never deleted with the
--     quotation) or a photo taken on the quotation itself
--     ({tenant}/quotations/{quotation}/…, removed when the quotation is deleted)
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS include_photos boolean NOT NULL DEFAULT false;
ALTER TABLE quotation_items ADD COLUMN IF NOT EXISTS photo_path text;
