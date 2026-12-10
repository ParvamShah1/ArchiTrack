-- Per-tenant switch: print the salesperson's name on challans and walk-in
-- receipts (Settings → Salesperson on challan). On by default, so businesses
-- that already print it keep doing so.
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS show_salesperson_on_challan BOOLEAN NOT NULL DEFAULT true;
