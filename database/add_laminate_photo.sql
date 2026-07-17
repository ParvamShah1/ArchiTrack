-- Optional photo per laminate entry. Additive + nullable.
ALTER TABLE laminate_entries ADD COLUMN IF NOT EXISTS photo_path text;

-- Public bucket for laminate photos (uploads go through server actions with
-- tenant checks; public read serves the images via CDN).
INSERT INTO storage.buckets (id, name, public)
VALUES ('laminate-photos', 'laminate-photos', true)
ON CONFLICT (id) DO NOTHING;
