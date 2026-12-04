-- Salesperson on the customer (Salespersons feature).
--
-- A customer can be given up to two salespersons when it is created / edited.
-- Wherever that customer is then picked (challan, quotation, new site) the
-- salesperson is filled in automatically; a site's own salesperson still wins.
--
-- Additive only: one new column with a default. Nothing existing is changed,
-- and no existing customer gets a salesperson until someone sets one.
ALTER TABLE customers ADD COLUMN IF NOT EXISTS salesperson_ids UUID[] NOT NULL DEFAULT '{}';
COMMENT ON COLUMN customers.salesperson_ids IS 'Default salesperson(s) for this customer (salespersons.id, max 2); auto-filled on challans/quotations/sites';
