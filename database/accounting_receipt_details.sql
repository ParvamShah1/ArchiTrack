-- What Tally prints on a receipt and ours didn't keep: the customer's address,
-- the cheque date and the customer's bank. Run after accounting_separate_ledgers.sql.
-- Additive: three empty columns, and the function that saves a receipt fills them.

ALTER TABLE public.accounting_receipts ADD COLUMN IF NOT EXISTS party_address text;
ALTER TABLE public.accounting_receipts ADD COLUMN IF NOT EXISTS instrument_date date;
ALTER TABLE public.accounting_receipts ADD COLUMN IF NOT EXISTS party_bank text;

CREATE OR REPLACE FUNCTION public.accounting_add_receipt(p_tenant_id uuid, p_pay jsonb, p_extra jsonb, p_from jsonb, p_auto boolean)
RETURNS accounting_receipts
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  p payments := jsonb_populate_record(NULL::payments, p_pay);
  h accounting_receipts := jsonb_populate_record(NULL::accounting_receipts, COALESCE(p_extra, '{}'::jsonb));
  c customers;
  r accounting_receipts;
  v_num int;
  v_start int;
  v_fy text;
BEGIN
  SELECT * INTO c FROM customers WHERE id = p.customer_id AND tenant_id = p_tenant_id;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Customer not found'; END IF;
  IF NOT c.is_accounting THEN RAISE EXCEPTION 'This customer is not enabled for accounting'; END IF;
  IF p.site_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sites WHERE id = p.site_id AND tenant_id = p_tenant_id) THEN
    RAISE EXCEPTION 'Site not found';
  END IF;

  -- Financial year from the date itself: April to March, written 26-27
  v_start := extract(year FROM p.payment_date)::int - CASE WHEN extract(month FROM p.payment_date) < 4 THEN 1 ELSE 0 END;
  v_fy := lpad((v_start % 100)::text, 2, '0') || '-' || lpad(((v_start + 1) % 100)::text, 2, '0');

  -- Held until this save finishes, so two people can't get one number
  PERFORM pg_advisory_xact_lock((('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(60)::bigint) # x'D4D4D4D4D4D4'::bigint);
  SELECT COALESCE(max(split_part(receipt_number, '/', 3)::int), 0) + 1 INTO v_num
  FROM accounting_receipts WHERE tenant_id = p_tenant_id AND financial_year = v_fy;

  INSERT INTO accounting_receipts (
    tenant_id, receipt_number, financial_year, receipt_date, customer_id, party_name, party_firm_name, party_gstin,
    amount, payment_method, reference_no, bank_account_id, bank_label, notes, site_id, from_payment, auto_moved,
    party_address, instrument_date, party_bank)
  VALUES (
    p_tenant_id, 'R/' || v_fy || '/' || lpad(v_num::text, GREATEST(4, length(v_num::text)), '0'), v_fy,
    p.payment_date, c.id, c.name, c.firm_name, c.gstin,
    p.amount, p.payment_method, h.reference_no, h.bank_account_id, h.bank_label, p.notes, p.site_id, p_from, p_auto,
    NULLIF(concat_ws(', ', NULLIF(btrim(c.address_line1), ''), NULLIF(btrim(c.address_line2), ''), NULLIF(btrim(c.city), ''), NULLIF(btrim(c.state), ''), NULLIF(btrim(c.pincode), '')), ''),
    h.instrument_date, h.party_bank)
  RETURNING * INTO r;
  RETURN r;
END;
$function$;
