-- Per-tenant opt-in feature: track whether a signed copy of each challan was received
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS track_signed_challans BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE challans ADD COLUMN IF NOT EXISTS signed_copy_received BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE challans ADD COLUMN IF NOT EXISTS signed_copy_received_at TIMESTAMP WITH TIME ZONE;
