-- Money paid to suppliers, in accounting. Run after accounting_purchase_bills.sql.
-- Additive: two new tables, four functions and one trigger on purchase_bills.
-- Nothing already saved is changed.
--
-- A payment is in one ledger only: `creditor_payments` is Creditors,
-- `supplier_payments` is accounting. A payment voucher can be matched to GST
-- bills; what isn't matched is "on account".

CREATE TABLE IF NOT EXISTS public.supplier_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  voucher_number text NOT NULL,             -- PV/26-27/0001
  financial_year text NOT NULL,
  payment_date date NOT NULL,
  creditor_id uuid NOT NULL REFERENCES public.creditors(id) ON DELETE RESTRICT,
  -- Copies, so an old voucher doesn't change when the supplier is edited
  party_name text NOT NULL,
  party_firm_name text,
  party_gstin text,
  party_address text,
  party_bank text,                          -- supplier's account a bank transfer went to
  amount numeric NOT NULL CHECK (amount > 0),
  payment_method text NOT NULL,
  reference_no text,                        -- cheque or UTR number
  instrument_date date,
  bank_account_id uuid REFERENCES public.tenant_bank_accounts(id) ON DELETE SET NULL,
  bank_label text,
  notes text,
  -- The Creditors payment this was moved from, so it can go back
  from_payment jsonb,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, voucher_number)
);
CREATE INDEX IF NOT EXISTS idx_supplier_payments_creditor ON public.supplier_payments (creditor_id);
CREATE INDEX IF NOT EXISTS idx_supplier_payments_date ON public.supplier_payments (tenant_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_supplier_payments_bank ON public.supplier_payments (bank_account_id) WHERE bank_account_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.supplier_payment_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  payment_id uuid NOT NULL REFERENCES public.supplier_payments(id) ON DELETE CASCADE,
  bill_id uuid NOT NULL REFERENCES public.purchase_bills(id) ON DELETE CASCADE,
  amount numeric NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (payment_id, bill_id)
);
CREATE INDEX IF NOT EXISTS idx_supplier_payment_allocations_bill ON public.supplier_payment_allocations (bill_id);
CREATE INDEX IF NOT EXISTS idx_supplier_payment_allocations_tenant ON public.supplier_payment_allocations (tenant_id);

-- Each business sees only its own. Vouchers are cancelled, never deleted, so no
-- number goes missing.
ALTER TABLE public.supplier_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_payment_allocations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS supplier_payments_select ON public.supplier_payments;
CREATE POLICY supplier_payments_select ON public.supplier_payments FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()));
DROP POLICY IF EXISTS supplier_payments_insert ON public.supplier_payments;
CREATE POLICY supplier_payments_insert ON public.supplier_payments FOR INSERT TO authenticated
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));
DROP POLICY IF EXISTS supplier_payments_update ON public.supplier_payments;
CREATE POLICY supplier_payments_update ON public.supplier_payments FOR UPDATE TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));
DROP POLICY IF EXISTS supplier_payment_allocations_all ON public.supplier_payment_allocations;
CREATE POLICY supplier_payment_allocations_all ON public.supplier_payment_allocations FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));
REVOKE ALL ON public.supplier_payments, public.supplier_payment_allocations FROM anon;

-- Matches a payment to bills, replacing what it was matched to before.
-- p_allocations: [{ "bill_id": uuid, "amount": number }]; [] = all on account.
CREATE OR REPLACE FUNCTION public.set_supplier_payment_allocations(p_tenant_id uuid, p_payment_id uuid, p_allocations jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  r supplier_payments;
  a record;
  b purchase_bills;
  v_paid numeric;
  v_sum numeric := 0;
BEGIN
  SELECT * INTO r FROM supplier_payments WHERE id = p_payment_id AND tenant_id = p_tenant_id FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Payment not found'; END IF;
  IF r.status = 'cancelled' THEN RAISE EXCEPTION 'This payment is cancelled and can''t be changed'; END IF;

  DELETE FROM supplier_payment_allocations WHERE payment_id = r.id AND tenant_id = p_tenant_id;

  FOR a IN
    SELECT x.bill_id, round(sum(x.amount), 2) AS amount
    FROM jsonb_to_recordset(COALESCE(p_allocations, '[]'::jsonb)) AS x(bill_id uuid, amount numeric)
    GROUP BY x.bill_id ORDER BY x.bill_id
  LOOP
    IF a.amount IS NULL OR a.amount <= 0 THEN RAISE EXCEPTION 'Enter an amount above zero for each bill'; END IF;
    -- Locked, so two payments can't both pay the same balance
    SELECT * INTO b FROM purchase_bills WHERE id = a.bill_id AND tenant_id = p_tenant_id FOR UPDATE;
    IF b.id IS NULL THEN RAISE EXCEPTION 'Bill not found'; END IF;
    IF b.status = 'cancelled' THEN RAISE EXCEPTION 'Bill % is cancelled', b.entry_number; END IF;
    IF b.creditor_id <> r.creditor_id THEN RAISE EXCEPTION 'Bill % is from another supplier', b.entry_number; END IF;
    SELECT COALESCE(sum(amount), 0) INTO v_paid
    FROM supplier_payment_allocations WHERE bill_id = b.id AND tenant_id = p_tenant_id;
    IF a.amount > b.total_amount - v_paid THEN
      RAISE EXCEPTION 'Bill % has only Rs. % due', b.entry_number, b.total_amount - v_paid;
    END IF;
    INSERT INTO supplier_payment_allocations (tenant_id, payment_id, bill_id, amount)
    VALUES (p_tenant_id, r.id, b.id, a.amount);
    v_sum := v_sum + a.amount;
  END LOOP;

  IF v_sum > r.amount THEN RAISE EXCEPTION 'The bill amounts add up to more than the money paid'; END IF;
  UPDATE supplier_payments SET updated_at = now() WHERE id = r.id;
END;
$function$;

-- Makes a payment voucher, all or nothing. p_payment has the fields of
-- supplier_payments. With p_from it is moved out of Creditors instead: that
-- payment's supplier, date, method and notes are used, and p_payment.amount can
-- be only a part of it (the rest stays in Creditors).
CREATE OR REPLACE FUNCTION public.save_supplier_payment(p_tenant_id uuid, p_payment jsonb, p_from uuid, p_allocations jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  h supplier_payments := jsonb_populate_record(NULL::supplier_payments, p_payment);
  o creditor_payments;
  c creditors;
  v_id uuid;
  v_num int;
  v_start int;
  v_fy text;
  v_number text;
BEGIN
  IF p_from IS NOT NULL THEN
    SELECT * INTO o FROM creditor_payments WHERE id = p_from AND tenant_id = p_tenant_id FOR UPDATE;
    IF o.id IS NULL THEN RAISE EXCEPTION 'Payment not found. It may already be in accounting.'; END IF;
    h.creditor_id := o.creditor_id;
    h.payment_date := o.payment_date;
    h.payment_method := o.payment_method;
    h.notes := o.notes;
    h.amount := COALESCE(h.amount, o.amount);
    IF h.amount > o.amount THEN RAISE EXCEPTION 'This payment is only Rs. %', o.amount; END IF;
  END IF;
  IF h.amount IS NULL OR h.amount <= 0 THEN RAISE EXCEPTION 'Enter the amount paid'; END IF;

  SELECT * INTO c FROM creditors WHERE id = h.creditor_id AND tenant_id = p_tenant_id;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Supplier not found'; END IF;
  IF NOT c.is_accounting THEN RAISE EXCEPTION 'This supplier is not enabled for accounting'; END IF;

  -- Financial year from the date itself: April to March, written 26-27
  v_start := extract(year FROM h.payment_date)::int - CASE WHEN extract(month FROM h.payment_date) < 4 THEN 1 ELSE 0 END;
  v_fy := lpad((v_start % 100)::text, 2, '0') || '-' || lpad(((v_start + 1) % 100)::text, 2, '0');

  -- Held until this save finishes, so two people can't get one number
  PERFORM pg_advisory_xact_lock((('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(60)::bigint) # x'C3C3C3C3C3C3'::bigint);
  SELECT COALESCE(max(split_part(voucher_number, '/', 3)::int), 0) + 1 INTO v_num
  FROM supplier_payments WHERE tenant_id = p_tenant_id AND financial_year = v_fy;
  v_number := 'PV/' || v_fy || '/' || lpad(v_num::text, GREATEST(4, length(v_num::text)), '0');

  INSERT INTO supplier_payments (
    tenant_id, voucher_number, financial_year, payment_date, creditor_id, party_name, party_firm_name, party_gstin,
    party_address, party_bank, amount, payment_method, reference_no, instrument_date, bank_account_id, bank_label, notes, from_payment)
  VALUES (
    p_tenant_id, v_number, v_fy, h.payment_date, c.id, c.name, c.firm_name, c.gstin,
    NULLIF(concat_ws(', ', NULLIF(btrim(c.address_line1), ''), NULLIF(btrim(c.address_line2), ''), NULLIF(btrim(c.city), ''), NULLIF(btrim(c.state), ''), NULLIF(btrim(c.pincode), '')), ''),
    h.party_bank, h.amount, h.payment_method, h.reference_no, h.instrument_date, h.bank_account_id, h.bank_label, h.notes,
    CASE WHEN o.id IS NOT NULL THEN to_jsonb(o) END)
  RETURNING id INTO v_id;

  IF o.id IS NOT NULL THEN
    IF h.amount = o.amount THEN
      DELETE FROM creditor_payments WHERE id = o.id AND tenant_id = p_tenant_id;
    ELSE
      UPDATE creditor_payments SET amount = amount - h.amount, updated_at = now() WHERE id = o.id AND tenant_id = p_tenant_id;
    END IF;
  END IF;

  PERFORM set_supplier_payment_allocations(p_tenant_id, v_id, p_allocations);
  RETURN jsonb_build_object('id', v_id, 'voucher_number', v_number);
END;
$function$;

-- Cancels a voucher: it keeps its number and its bills are due again.
-- p_to_creditors: the money was paid, so put it in the Creditors ledger.
CREATE OR REPLACE FUNCTION public.cancel_supplier_payment(p_tenant_id uuid, p_id uuid, p_reason text, p_to_creditors boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  r supplier_payments;
  v_from uuid;
BEGIN
  SELECT * INTO r FROM supplier_payments WHERE id = p_id AND tenant_id = p_tenant_id FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Payment not found'; END IF;
  IF r.status = 'cancelled' THEN RAISE EXCEPTION 'This payment is already cancelled'; END IF;

  DELETE FROM supplier_payment_allocations WHERE payment_id = r.id AND tenant_id = p_tenant_id;
  UPDATE supplier_payments
  SET status = 'cancelled', cancelled_at = now(), cancel_reason = p_reason, updated_at = now()
  WHERE id = r.id;
  IF NOT COALESCE(p_to_creditors, false) THEN RETURN; END IF;

  -- If the rest of the payment it was split from is still there, join them again
  v_from := (r.from_payment ->> 'id')::uuid;
  UPDATE creditor_payments SET amount = amount + r.amount, updated_at = now()
  WHERE id = v_from AND tenant_id = p_tenant_id AND creditor_id = r.creditor_id;
  IF FOUND THEN RETURN; END IF;
  INSERT INTO creditor_payments (id, tenant_id, creditor_id, amount, payment_date, payment_method, notes, created_at)
  VALUES (COALESCE(v_from, gen_random_uuid()), p_tenant_id, r.creditor_id, r.amount, r.payment_date, r.payment_method, r.notes,
    COALESCE((r.from_payment ->> 'created_at')::timestamptz, now()));
END;
$function$;

-- A bill can't go below what is already paid on it; a cancelled one lets go of
-- its payments, and that money becomes on account.
CREATE OR REPLACE FUNCTION public.purchase_bill_check_payments()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  v_paid numeric;
BEGIN
  IF NEW.status = 'cancelled' THEN
    IF OLD.status <> 'cancelled' THEN
      DELETE FROM supplier_payment_allocations WHERE bill_id = NEW.id AND tenant_id = NEW.tenant_id;
    END IF;
  ELSIF NEW.total_amount < OLD.total_amount THEN
    SELECT COALESCE(sum(amount), 0) INTO v_paid
    FROM supplier_payment_allocations WHERE bill_id = NEW.id AND tenant_id = NEW.tenant_id;
    IF NEW.total_amount < v_paid THEN
      RAISE EXCEPTION 'Rs. % is already paid against this bill, so its total can''t be less. Change the payment first.', v_paid;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS trg_purchase_bill_check_payments ON public.purchase_bills;
CREATE TRIGGER trg_purchase_bill_check_payments BEFORE UPDATE ON public.purchase_bills
  FOR EACH ROW EXECUTE FUNCTION public.purchase_bill_check_payments();

-- What is owed to every supplier in the books. Above zero = we owe them.
CREATE OR REPLACE FUNCTION public.accounting_supplier_balances(p_tenant_id uuid)
RETURNS TABLE (creditor_id uuid, name text, firm_name text, opening numeric, billed numeric, paid numeric, balance numeric)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
  WITH bill AS (
    SELECT b.creditor_id, sum(b.total_amount) t FROM purchase_bills b
    WHERE b.tenant_id = p_tenant_id AND b.status = 'active' GROUP BY 1
  ), pay AS (
    SELECT s.creditor_id, sum(s.amount) t FROM supplier_payments s
    WHERE s.tenant_id = p_tenant_id AND s.status = 'active' GROUP BY 1
  ), sup AS (
    SELECT c.id, c.name::text AS name, c.firm_name::text AS firm_name,
      CASE c.accounting_ob_type WHEN 'credit' THEN c.accounting_ob_amount WHEN 'debit' THEN -c.accounting_ob_amount ELSE 0 END AS opening,
      COALESCE(bill.t, 0) AS billed, COALESCE(pay.t, 0) AS paid
    FROM creditors c
    LEFT JOIN bill ON bill.creditor_id = c.id
    LEFT JOIN pay ON pay.creditor_id = c.id
    WHERE c.tenant_id = p_tenant_id AND (c.is_accounting OR bill.t IS NOT NULL OR pay.t IS NOT NULL)
  )
  SELECT s.id, s.name, s.firm_name, COALESCE(s.opening, 0), s.billed, s.paid, COALESCE(s.opening, 0) + s.billed - s.paid
  FROM sup s ORDER BY lower(s.name), s.id;
$function$;

DO $do$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'set_supplier_payment_allocations(uuid, uuid, jsonb)', 'save_supplier_payment(uuid, jsonb, uuid, jsonb)',
    'cancel_supplier_payment(uuid, uuid, text, boolean)', 'accounting_supplier_balances(uuid)'] LOOP
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.' || f || ' FROM PUBLIC, anon';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || f || ' TO authenticated, service_role';
  END LOOP;
END $do$;
