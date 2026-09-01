-- Allow challan items to be priced per square metre.
-- The live CHECK constraint (not recorded in challans_schema.sql) restricted
-- rate_unit to piece|sqft|rft|cft, so 'sqmtr' has to be added to it.
--
-- Widening a CHECK is backward compatible: the previously deployed app only
-- ever writes the original four values, so it keeps working unchanged.
ALTER TABLE challan_items DROP CONSTRAINT IF EXISTS challan_items_rate_unit_check;

ALTER TABLE challan_items ADD CONSTRAINT challan_items_rate_unit_check
  CHECK (rate_unit = ANY (ARRAY['piece'::text, 'sqft'::text, 'sqmtr'::text, 'rft'::text, 'cft'::text]));

-- quotation_items intentionally has no rate_unit CHECK (verified live), so it
-- already accepts 'sqmtr' with no change.
