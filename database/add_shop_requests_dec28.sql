-- Two shop requests. Additive only: nothing existing changes until a shop
-- types a discount or switches the setting on.

-- Site selections: discount as typed, e.g. "10%" or "50 per sheet".
ALTER TABLE laminate_entries ADD COLUMN IF NOT EXISTS discount TEXT;

-- Settings → Optional features → "Print 2 copies of every challan".
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS print_two_challan_copies BOOLEAN NOT NULL DEFAULT false;
