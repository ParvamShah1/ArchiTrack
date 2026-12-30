-- GST purchase bills. Run after accounting_sales_invoices.sql.
-- Additive: empty columns on creditors and purchases, two new tables, two functions.
--
-- A purchase counts in the Creditors balance until it goes on a GST bill; from
-- then on only the bill counts, in accounting. Bills never touch stock: the
-- purchase already added it.

-- ── Supplier details for accounting ──────────────────────────────────────

ALTER TABLE public.creditors
  ADD COLUMN IF NOT EXISTS is_accounting boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS firm_name text,
  ADD COLUMN IF NOT EXISTS pan text,
  ADD COLUMN IF NOT EXISTS address_line1 text,
  ADD COLUMN IF NOT EXISTS address_line2 text,
  ADD COLUMN IF NOT EXISTS city text,
  ADD COLUMN IF NOT EXISTS state text,
  ADD COLUMN IF NOT EXISTS state_code text,
  ADD COLUMN IF NOT EXISTS pincode text,
  ADD COLUMN IF NOT EXISTS credit_days integer CHECK (credit_days BETWEEN 0 AND 365),
  -- {account_holder, bank_name, account_number, ifsc}
  ADD COLUMN IF NOT EXISTS bank_details jsonb,
  -- Opening balance in the accounting ledger. credit = we owe them, debit = advance paid
  ADD COLUMN IF NOT EXISTS accounting_ob_type text CHECK (accounting_ob_type IN ('debit', 'credit')),
  ADD COLUMN IF NOT EXISTS accounting_ob_amount numeric CHECK (accounting_ob_amount > 0),
  ADD COLUMN IF NOT EXISTS accounting_ob_date date;

-- ── Bills ────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.purchase_bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  entry_number text NOT NULL,               -- our own number, P/26-27/0001
  financial_year text NOT NULL,             -- of entry_date
  entry_date date NOT NULL,

  -- As printed on the supplier's bill. Only an unregistered supplier may have no number
  supplier_invoice_no text,
  supplier_invoice_date date NOT NULL,
  supplier_invoice_fy text NOT NULL,
  due_date date,

  creditor_id uuid NOT NULL REFERENCES public.creditors(id) ON DELETE RESTRICT,
  -- Copies: a saved bill doesn't change when the supplier is edited
  supplier_name text NOT NULL,
  supplier_firm_name text,
  supplier_gstin text,
  supplier_details jsonb NOT NULL DEFAULT '{}', -- {pan, address_line1, address_line2, city, state, state_code, pincode}

  place_of_supply_code text NOT NULL,
  is_igst boolean NOT NULL DEFAULT false,
  itc_eligible boolean NOT NULL DEFAULT false,
  -- Optional Tally fields: order no., receipt note, transport, e-way bill...
  details jsonb NOT NULL DEFAULT '{}',

  taxable_value numeric NOT NULL DEFAULT 0,
  cgst_amount numeric NOT NULL DEFAULT 0,
  sgst_amount numeric NOT NULL DEFAULT 0,
  igst_amount numeric NOT NULL DEFAULT 0,
  round_off numeric NOT NULL DEFAULT 0,
  total_amount numeric NOT NULL DEFAULT 0,

  notes text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, entry_number)
);
CREATE INDEX IF NOT EXISTS idx_purchase_bills_tenant_date ON public.purchase_bills (tenant_id, entry_date DESC);
CREATE INDEX IF NOT EXISTS idx_purchase_bills_creditor ON public.purchase_bills (creditor_id);
-- One supplier's invoice number only once in a financial year
CREATE UNIQUE INDEX IF NOT EXISTS purchase_bills_supplier_invoice_once
  ON public.purchase_bills (tenant_id, creditor_id, supplier_invoice_fy, upper(regexp_replace(supplier_invoice_no, '\s', '', 'g')))
  WHERE status = 'active' AND supplier_invoice_no IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.purchase_bill_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  bill_id uuid NOT NULL REFERENCES public.purchase_bills(id) ON DELETE CASCADE,
  sl_no integer NOT NULL,
  product_id uuid REFERENCES public.accounting_products(id) ON DELETE SET NULL,
  description text NOT NULL,
  hsn_sac text,                             -- may be missing on an unregistered supplier's bill
  quantity numeric NOT NULL,
  unit text NOT NULL,
  rate numeric NOT NULL,
  discount_percent numeric NOT NULL DEFAULT 0,
  gst_rate numeric NOT NULL,
  taxable_value numeric NOT NULL,
  cgst_amount numeric NOT NULL DEFAULT 0,
  sgst_amount numeric NOT NULL DEFAULT 0,
  igst_amount numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_purchase_bill_items_bill ON public.purchase_bill_items (bill_id);

-- The GST bill a purchase is on
ALTER TABLE public.purchases
  ADD COLUMN IF NOT EXISTS purchase_bill_id uuid REFERENCES public.purchase_bills(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_purchases_bill ON public.purchases (purchase_bill_id) WHERE purchase_bill_id IS NOT NULL;

-- Bills can be cancelled but not deleted, so no entry number goes missing
ALTER TABLE public.purchase_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_bill_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS purchase_bills_select ON public.purchase_bills;
CREATE POLICY purchase_bills_select ON public.purchase_bills FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()));
DROP POLICY IF EXISTS purchase_bills_insert ON public.purchase_bills;
CREATE POLICY purchase_bills_insert ON public.purchase_bills FOR INSERT TO authenticated
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));
DROP POLICY IF EXISTS purchase_bills_update ON public.purchase_bills;
CREATE POLICY purchase_bills_update ON public.purchase_bills FOR UPDATE TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));
DROP POLICY IF EXISTS purchase_bill_items_all ON public.purchase_bill_items;
CREATE POLICY purchase_bill_items_all ON public.purchase_bill_items FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));
REVOKE ALL ON public.purchase_bills, public.purchase_bill_items FROM anon;

-- ── Save and cancel ──────────────────────────────────────────────────────

-- New bill (p_id null) or a change to one, with its lines, all or nothing.
-- p_purchases: purchases to put on a new bill; an existing bill keeps its own.
CREATE OR REPLACE FUNCTION public.save_purchase_bill(p_tenant_id uuid, p_id uuid, p_header jsonb, p_items jsonb, p_purchases uuid[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  h purchase_bills := jsonb_populate_record(NULL::purchase_bills, p_header);
  o purchase_bills;
  v_id uuid := p_id;
  v_number text;
  v_num int;
  v_other text;
  v_ids uuid[] := ARRAY(SELECT DISTINCT unnest(COALESCE(p_purchases, '{}')));
BEGIN
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Add at least one item';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM creditors WHERE id = h.creditor_id AND tenant_id = p_tenant_id AND is_accounting) THEN
    RAISE EXCEPTION 'This supplier is not enabled for accounting';
  END IF;

  -- Held until this save finishes, so two people can't get one number or enter one bill twice
  PERFORM pg_advisory_xact_lock((('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(60)::bigint) # x'E5E5E5E5E5E5'::bigint);

  IF h.supplier_invoice_no IS NOT NULL THEN
    SELECT entry_number INTO v_other FROM purchase_bills
    WHERE tenant_id = p_tenant_id AND creditor_id = h.creditor_id AND status = 'active'
      AND supplier_invoice_fy = h.supplier_invoice_fy AND id IS DISTINCT FROM p_id
      AND upper(regexp_replace(supplier_invoice_no, '\s', '', 'g')) = upper(regexp_replace(h.supplier_invoice_no, '\s', '', 'g'));
    IF v_other IS NOT NULL THEN
      RAISE EXCEPTION 'Invoice % from this supplier is already entered as %', h.supplier_invoice_no, v_other;
    END IF;
  END IF;

  IF p_id IS NULL THEN
    SELECT COALESCE(max(split_part(entry_number, '/', 3)::int), 0) + 1 INTO v_num
    FROM purchase_bills WHERE tenant_id = p_tenant_id AND financial_year = h.financial_year;
    v_number := 'P/' || h.financial_year || '/' || lpad(v_num::text, GREATEST(4, length(v_num::text)), '0');
    INSERT INTO purchase_bills (tenant_id, entry_number, financial_year, entry_date, supplier_invoice_date, supplier_invoice_fy, creditor_id, supplier_name, place_of_supply_code)
    VALUES (p_tenant_id, v_number, h.financial_year, h.entry_date, h.supplier_invoice_date, h.supplier_invoice_fy, h.creditor_id, h.supplier_name, h.place_of_supply_code)
    RETURNING id INTO v_id;
  ELSE
    SELECT * INTO o FROM purchase_bills WHERE id = p_id AND tenant_id = p_tenant_id FOR UPDATE;
    IF o.id IS NULL THEN RAISE EXCEPTION 'Bill not found'; END IF;
    IF o.status = 'cancelled' THEN RAISE EXCEPTION 'This bill is cancelled and can''t be changed'; END IF;
    IF o.creditor_id <> h.creditor_id THEN RAISE EXCEPTION 'The supplier of a bill can''t be changed'; END IF;
    IF o.financial_year <> h.financial_year THEN RAISE EXCEPTION 'The entry date must stay in financial year %', o.financial_year; END IF;
    v_number := o.entry_number;
    DELETE FROM purchase_bill_items WHERE bill_id = p_id AND tenant_id = p_tenant_id;
  END IF;

  UPDATE purchase_bills SET
    entry_date = h.entry_date,
    supplier_invoice_no = h.supplier_invoice_no,
    supplier_invoice_date = h.supplier_invoice_date,
    supplier_invoice_fy = h.supplier_invoice_fy,
    due_date = h.due_date,
    supplier_name = h.supplier_name,
    supplier_firm_name = h.supplier_firm_name,
    supplier_gstin = h.supplier_gstin,
    supplier_details = COALESCE(h.supplier_details, '{}'),
    place_of_supply_code = h.place_of_supply_code,
    is_igst = h.is_igst,
    itc_eligible = h.itc_eligible,
    details = COALESCE(h.details, '{}'),
    taxable_value = h.taxable_value,
    cgst_amount = h.cgst_amount,
    sgst_amount = h.sgst_amount,
    igst_amount = h.igst_amount,
    round_off = h.round_off,
    total_amount = h.total_amount,
    notes = h.notes,
    updated_at = now()
  WHERE id = v_id AND tenant_id = p_tenant_id;

  INSERT INTO purchase_bill_items (
    tenant_id, bill_id, sl_no, product_id, description, hsn_sac, quantity, unit, rate,
    discount_percent, gst_rate, taxable_value, cgst_amount, sgst_amount, igst_amount)
  SELECT p_tenant_id, v_id, i.sl_no, i.product_id, i.description, i.hsn_sac, i.quantity, i.unit, i.rate,
    i.discount_percent, i.gst_rate, i.taxable_value, i.cgst_amount, i.sgst_amount, i.igst_amount
  FROM jsonb_populate_recordset(NULL::purchase_bill_items, p_items) i;

  -- A new bill takes its purchases out of the Creditors balance
  IF p_id IS NULL AND cardinality(v_ids) > 0 THEN
    PERFORM 1 FROM purchases WHERE id = ANY (v_ids) AND tenant_id = p_tenant_id ORDER BY id FOR UPDATE;
    SELECT b.entry_number INTO v_other FROM purchases p JOIN purchase_bills b ON b.id = p.purchase_bill_id
    WHERE p.id = ANY (v_ids) AND p.tenant_id = p_tenant_id LIMIT 1;
    IF v_other IS NOT NULL THEN RAISE EXCEPTION 'One of these purchases is already on GST bill %', v_other; END IF;
    UPDATE purchases SET purchase_bill_id = v_id
    WHERE id = ANY (v_ids) AND tenant_id = p_tenant_id AND creditor_id = h.creditor_id;
    GET DIAGNOSTICS v_num = ROW_COUNT;
    IF v_num <> cardinality(v_ids) THEN RAISE EXCEPTION 'One of these purchases was deleted or belongs to another supplier'; END IF;
  END IF;

  RETURN jsonb_build_object('id', v_id, 'entry_number', v_number);
END;
$function$;

-- Cancels a bill. It keeps its number, and its purchases go back to the Creditors balance.
CREATE OR REPLACE FUNCTION public.cancel_purchase_bill(p_tenant_id uuid, p_id uuid, p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE purchase_bills
  SET status = 'cancelled', cancelled_at = now(), cancel_reason = p_reason, updated_at = now()
  WHERE id = p_id AND tenant_id = p_tenant_id AND status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION 'This bill is already cancelled'; END IF;
  UPDATE purchases SET purchase_bill_id = NULL WHERE purchase_bill_id = p_id AND tenant_id = p_tenant_id;
END;
$function$;

DO $do$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['save_purchase_bill(uuid, uuid, jsonb, jsonb, uuid[])', 'cancel_purchase_bill(uuid, uuid, text)'] LOOP
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.' || f || ' FROM PUBLIC, anon';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || f || ' TO authenticated, service_role';
  END LOOP;
END $do$;
