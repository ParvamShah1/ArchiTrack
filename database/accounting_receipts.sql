-- Receipts: money received, in the books. Run after sales_invoice_bank_details.sql.
-- Additive: two new tables, five functions and one trigger on sales_invoices.
-- Existing payments, invoices and challans are not changed.
--
-- The money itself stays one row in `payments` (the operations ledger). A
-- receipt says that payment is also in accounting, gives it a number, and can
-- be matched to invoices. What isn't matched is "on account".

CREATE TABLE IF NOT EXISTS public.accounting_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  receipt_number text NOT NULL,
  financial_year text NOT NULL,
  receipt_date date NOT NULL,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  -- Copies, so an old receipt doesn't change when the customer is edited
  party_name text NOT NULL,
  party_firm_name text,
  party_gstin text,
  amount numeric NOT NULL CHECK (amount > 0),
  payment_method text NOT NULL,
  reference_no text,
  bank_account_id uuid REFERENCES public.tenant_bank_accounts(id) ON DELETE SET NULL,
  bank_label text,
  notes text,
  payment_id uuid REFERENCES public.payments(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, receipt_number)
);

-- One payment can't be in the books twice
CREATE UNIQUE INDEX IF NOT EXISTS accounting_receipts_one_per_payment
  ON public.accounting_receipts (payment_id) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_accounting_receipts_customer ON public.accounting_receipts (tenant_id, customer_id);
CREATE INDEX IF NOT EXISTS idx_accounting_receipts_date ON public.accounting_receipts (tenant_id, receipt_date DESC);

CREATE TABLE IF NOT EXISTS public.accounting_receipt_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  receipt_id uuid NOT NULL REFERENCES public.accounting_receipts(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES public.sales_invoices(id) ON DELETE CASCADE,
  amount numeric NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (receipt_id, invoice_id)
);
CREATE INDEX IF NOT EXISTS idx_receipt_allocations_invoice ON public.accounting_receipt_allocations (invoice_id);
CREATE INDEX IF NOT EXISTS idx_receipt_allocations_tenant ON public.accounting_receipt_allocations (tenant_id);

-- Each business sees only its own. No delete on receipts: a deleted one would
-- hand its number out again, so they are cancelled instead.
ALTER TABLE public.accounting_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounting_receipt_allocations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS accounting_receipts_select ON public.accounting_receipts;
DROP POLICY IF EXISTS accounting_receipts_insert ON public.accounting_receipts;
DROP POLICY IF EXISTS accounting_receipts_update ON public.accounting_receipts;
DROP POLICY IF EXISTS accounting_receipt_allocations_all ON public.accounting_receipt_allocations;
CREATE POLICY accounting_receipts_select ON public.accounting_receipts FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()));
CREATE POLICY accounting_receipts_insert ON public.accounting_receipts FOR INSERT TO authenticated
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));
CREATE POLICY accounting_receipts_update ON public.accounting_receipts FOR UPDATE TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));
CREATE POLICY accounting_receipt_allocations_all ON public.accounting_receipt_allocations FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

-- Matches a receipt to invoices, replacing what it was matched to before.
-- p_allocations: [{ "invoice_id": uuid, "amount": number }]; [] = all on account.
CREATE OR REPLACE FUNCTION public.set_receipt_allocations(p_tenant_id uuid, p_receipt_id uuid, p_allocations jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  r accounting_receipts;
  a record;
  v_total numeric;
  v_status text;
  v_number text;
  v_customer uuid;
  v_paid numeric;
  v_sum numeric := 0;
BEGIN
  SELECT * INTO r FROM accounting_receipts WHERE id = p_receipt_id AND tenant_id = p_tenant_id FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Receipt not found'; END IF;
  IF r.status = 'cancelled' THEN RAISE EXCEPTION 'This receipt is cancelled and can''t be changed'; END IF;

  DELETE FROM accounting_receipt_allocations WHERE receipt_id = r.id AND tenant_id = p_tenant_id;

  FOR a IN
    SELECT x.invoice_id, round(sum(x.amount), 2) AS amount
    FROM jsonb_to_recordset(COALESCE(p_allocations, '[]'::jsonb)) AS x(invoice_id uuid, amount numeric)
    GROUP BY x.invoice_id ORDER BY x.invoice_id
  LOOP
    IF a.amount IS NULL OR a.amount <= 0 THEN RAISE EXCEPTION 'Enter an amount above zero for each invoice'; END IF;
    -- Locked, so two receipts can't both pay the same balance
    SELECT total_amount, status, invoice_number, customer_id INTO v_total, v_status, v_number, v_customer
    FROM sales_invoices WHERE id = a.invoice_id AND tenant_id = p_tenant_id FOR UPDATE;
    IF v_number IS NULL THEN RAISE EXCEPTION 'Invoice not found'; END IF;
    IF v_status = 'cancelled' THEN RAISE EXCEPTION 'Invoice % is cancelled', v_number; END IF;
    IF v_customer IS DISTINCT FROM r.customer_id THEN RAISE EXCEPTION 'Invoice % is for another customer', v_number; END IF;
    SELECT COALESCE(sum(amount), 0) INTO v_paid
    FROM accounting_receipt_allocations WHERE invoice_id = a.invoice_id AND tenant_id = p_tenant_id;
    IF a.amount > v_total - v_paid THEN
      RAISE EXCEPTION 'Invoice % has only Rs. % due', v_number, v_total - v_paid;
    END IF;
    INSERT INTO accounting_receipt_allocations (tenant_id, receipt_id, invoice_id, amount)
    VALUES (p_tenant_id, r.id, a.invoice_id, a.amount);
    v_sum := v_sum + a.amount;
  END LOOP;

  IF v_sum > r.amount THEN RAISE EXCEPTION 'The invoice amounts add up to more than the money received'; END IF;
  UPDATE accounting_receipts SET updated_at = now() WHERE id = r.id;
END;
$function$;

-- Makes a receipt, all or nothing. Either p_payment is a new payment to record
-- in the operations ledger as well, or p_receipt.payment_id is one that is
-- already there (its amount, date, method and customer are then used).
CREATE OR REPLACE FUNCTION public.save_receipt(p_tenant_id uuid, p_receipt jsonb, p_payment jsonb, p_allocations jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  h accounting_receipts;
  p payments;
  c customers;
  v_id uuid;
  v_num int;
  v_number text;
  v_start int;
  v_fy text;
BEGIN
  h := jsonb_populate_record(NULL::accounting_receipts, p_receipt);

  IF p_payment IS NOT NULL AND jsonb_typeof(p_payment) = 'object' THEN
    p := jsonb_populate_record(NULL::payments, p_payment);
    INSERT INTO payments (tenant_id, customer_id, amount, payment_date, payment_method, notes, challan_id, challan_ids, site_id)
    VALUES (p_tenant_id, p.customer_id, p.amount, p.payment_date, p.payment_method, p.notes, p.challan_id, p.challan_ids, p.site_id)
    RETURNING * INTO p;
  ELSE
    SELECT * INTO p FROM payments WHERE id = h.payment_id AND tenant_id = p_tenant_id FOR UPDATE;
    IF p.id IS NULL THEN RAISE EXCEPTION 'Payment not found'; END IF;
    IF EXISTS (SELECT 1 FROM accounting_receipts WHERE payment_id = p.id AND status = 'active') THEN
      RAISE EXCEPTION 'This payment is already in accounting';
    END IF;
  END IF;

  SELECT * INTO c FROM customers WHERE id = p.customer_id AND tenant_id = p_tenant_id;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Customer not found'; END IF;
  IF NOT c.is_accounting THEN RAISE EXCEPTION 'This customer is not enabled for accounting'; END IF;

  -- Financial year from the date itself: April to March, written 26-27
  v_start := extract(year FROM p.payment_date)::int - CASE WHEN extract(month FROM p.payment_date) < 4 THEN 1 ELSE 0 END;
  v_fy := lpad((v_start % 100)::text, 2, '0') || '-' || lpad(((v_start + 1) % 100)::text, 2, '0');

  -- Held until this save finishes, so two people can't get one number
  PERFORM pg_advisory_xact_lock((('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(60)::bigint) # x'D4D4D4D4D4D4'::bigint);
  SELECT COALESCE(max(split_part(receipt_number, '/', 3)::int), 0) + 1 INTO v_num
  FROM accounting_receipts WHERE tenant_id = p_tenant_id AND financial_year = v_fy;
  v_number := 'R/' || v_fy || '/' || lpad(v_num::text, GREATEST(4, length(v_num::text)), '0');

  INSERT INTO accounting_receipts (
    tenant_id, receipt_number, financial_year, receipt_date, customer_id, party_name, party_firm_name, party_gstin,
    amount, payment_method, reference_no, bank_account_id, bank_label, notes, payment_id)
  VALUES (
    p_tenant_id, v_number, v_fy, p.payment_date, c.id, c.name, c.firm_name, c.gstin,
    p.amount, p.payment_method, h.reference_no, h.bank_account_id, h.bank_label, p.notes, p.id)
  RETURNING id INTO v_id;

  PERFORM set_receipt_allocations(p_tenant_id, v_id, p_allocations);
  RETURN jsonb_build_object('id', v_id, 'receipt_number', v_number, 'payment_id', p.id);
END;
$function$;

-- Cancels a receipt: it keeps its number and its invoices are due again.
-- p_remove_payment: the money never came (a bounced cheque), so take the
-- payment out of the operations ledger as well.
CREATE OR REPLACE FUNCTION public.cancel_receipt(p_tenant_id uuid, p_id uuid, p_reason text, p_remove_payment boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  r accounting_receipts;
BEGIN
  SELECT * INTO r FROM accounting_receipts WHERE id = p_id AND tenant_id = p_tenant_id FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Receipt not found'; END IF;
  IF r.status = 'cancelled' THEN RAISE EXCEPTION 'This receipt is already cancelled'; END IF;

  DELETE FROM accounting_receipt_allocations WHERE receipt_id = r.id AND tenant_id = p_tenant_id;
  UPDATE accounting_receipts
  SET status = 'cancelled', cancelled_at = now(), cancel_reason = p_reason, updated_at = now()
  WHERE id = r.id;

  IF p_remove_payment AND r.payment_id IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM challans WHERE linked_payment_id = r.payment_id AND tenant_id = p_tenant_id) THEN
      RAISE EXCEPTION 'This payment is the advance on a challan. Cancel the receipt only, then change the advance on the challan.';
    END IF;
    DELETE FROM payments WHERE id = r.payment_id AND tenant_id = p_tenant_id;
  END IF;
END;
$function$;

-- An invoice can't go below what is matched to it; a cancelled one lets go of
-- its receipts, and that money becomes on account.
CREATE OR REPLACE FUNCTION public.sales_invoice_check_receipts()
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
      DELETE FROM accounting_receipt_allocations WHERE invoice_id = NEW.id AND tenant_id = NEW.tenant_id;
    END IF;
  ELSIF NEW.total_amount < OLD.total_amount THEN
    SELECT COALESCE(sum(amount), 0) INTO v_paid
    FROM accounting_receipt_allocations WHERE invoice_id = NEW.id AND tenant_id = NEW.tenant_id;
    IF NEW.total_amount < v_paid THEN
      RAISE EXCEPTION 'Rs. % is already received against this invoice, so its total can''t be less. Change the receipt first.', v_paid;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS trg_sales_invoice_check_receipts ON public.sales_invoices;
CREATE TRIGGER trg_sales_invoice_check_receipts BEFORE UPDATE ON public.sales_invoices
  FOR EACH ROW EXECUTE FUNCTION public.sales_invoice_check_receipts();

-- Accounting balance of every customer that is in the books
CREATE OR REPLACE FUNCTION public.accounting_customer_balances(p_tenant_id uuid)
RETURNS TABLE (customer_id uuid, name text, firm_name text, opening numeric, invoiced numeric, received numeric, balance numeric)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
  WITH inv AS (
    SELECT i.customer_id, sum(i.total_amount) t FROM sales_invoices i
    WHERE i.tenant_id = p_tenant_id AND i.status = 'active' GROUP BY 1
  ), rec AS (
    SELECT r.customer_id, sum(r.amount) t FROM accounting_receipts r
    WHERE r.tenant_id = p_tenant_id AND r.status = 'active' GROUP BY 1
  ), ob AS (
    SELECT o.customer_id, sum(CASE WHEN o.balance_type = 'debit' THEN o.amount ELSE -o.amount END) t
    FROM party_opening_balances o WHERE o.tenant_id = p_tenant_id AND o.ledger = 'accounting' GROUP BY 1
  )
  SELECT c.id, c.name::text, c.firm_name::text, COALESCE(ob.t, 0), COALESCE(inv.t, 0), COALESCE(rec.t, 0),
    COALESCE(ob.t, 0) + COALESCE(inv.t, 0) - COALESCE(rec.t, 0)
  FROM customers c
  LEFT JOIN inv ON inv.customer_id = c.id
  LEFT JOIN rec ON rec.customer_id = c.id
  LEFT JOIN ob ON ob.customer_id = c.id
  WHERE c.tenant_id = p_tenant_id AND (c.is_accounting OR inv.t IS NOT NULL OR rec.t IS NOT NULL)
  ORDER BY lower(c.name), c.id;
$function$;

REVOKE EXECUTE ON FUNCTION public.set_receipt_allocations(uuid, uuid, jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.save_receipt(uuid, jsonb, jsonb, jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.cancel_receipt(uuid, uuid, text, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.accounting_customer_balances(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_receipt_allocations(uuid, uuid, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_receipt(uuid, jsonb, jsonb, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_receipt(uuid, uuid, text, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.accounting_customer_balances(uuid) TO authenticated, service_role;
