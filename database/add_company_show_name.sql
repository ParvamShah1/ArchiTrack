-- Per-company switch: "Show company name on items". When off, the company's
-- name is left out of item names on challans, quotations, POs, pending items,
-- pickers and the inventory search (e.g. a placeholder company called
-- "Sample Set": "Sample Set Dyed Series 611 DYD" → "Dyed Series 611 DYD").
-- Owner-only management lists (Item names, Stock levels, Stock alerts) keep the
-- full name so companies can still be told apart there.
--
-- Additive: one new column, default true (no change for anyone until they
-- switch it off), and po_line_name rewritten with the same signature.

ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS show_name_on_items boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.companies.show_name_on_items IS 'Include the company name in item names on challans, quotations, POs (false for placeholder companies)';

-- PO line text: company (if shown) + grade + size + thickness
CREATE OR REPLACE FUNCTION public.po_line_name(p_company uuid, p_grade text, p_measurement text, p_thickness text)
RETURNS text
LANGUAGE sql STABLE
SET search_path TO 'public'
AS $$
  SELECT coalesce(nullif(concat_ws(' ',
    nullif(trim((SELECT name FROM companies WHERE id = p_company AND show_name_on_items)), ''),
    nullif(trim(p_grade), ''), nullif(trim(p_measurement), ''), nullif(trim(p_thickness), '')), ''), 'Item')
$$;
