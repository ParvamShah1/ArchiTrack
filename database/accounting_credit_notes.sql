-- Credit notes: lower a tax invoice after it is issued, for goods returned or a
-- rate reduced. Run after accounting_separate_ledgers.sql.
-- Additive: two new tables; the only functions changed are accounting ones.
--
-- A credit note is made from one invoice and lowers what is due on it. An
-- invoice with an active credit note can't be edited or cancelled. Notes are
-- cancelled, never deleted, so a number is never used twice. Stock is moved by
-- the goods return on the challan, not by the credit note.

CREATE TABLE IF NOT EXISTS public.credit_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  note_number text NOT NULL,
  financial_year text NOT NULL,
  note_date date NOT NULL,
  invoice_id uuid NOT NULL REFERENCES public.sales_invoices(id),
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('return', 'rate')),
  -- Tally's "Reason for issuing note": 01 sales return, 02 post sale discount, 04 correction in invoice, 07 others
  reason_code text NOT NULL CHECK (reason_code IN ('01', '02', '04', '07')),
  -- The buyer's own debit note for the same goods, if they sent one
  buyer_debit_note_no text,
  notes text,
  taxable_value numeric NOT NULL,
  cgst_amount numeric NOT NULL DEFAULT 0,
  sgst_amount numeric NOT NULL DEFAULT 0,
  igst_amount numeric NOT NULL DEFAULT 0,
  round_off numeric NOT NULL DEFAULT 0,
  total_amount numeric NOT NULL CHECK (total_amount > 0),
  -- Goods returns (challan_returns) this note is for
  source_return_ids uuid[],
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, note_number)
);
CREATE INDEX IF NOT EXISTS idx_credit_notes_invoice ON public.credit_notes (invoice_id);
CREATE INDEX IF NOT EXISTS idx_credit_notes_customer ON public.credit_notes (tenant_id, customer_id);
CREATE INDEX IF NOT EXISTS idx_credit_notes_date ON public.credit_notes (tenant_id, note_date DESC);
CREATE INDEX IF NOT EXISTS idx_credit_notes_returns ON public.credit_notes USING gin (source_return_ids);

CREATE TABLE IF NOT EXISTS public.credit_note_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  credit_note_id uuid NOT NULL REFERENCES public.credit_notes(id) ON DELETE CASCADE,
  -- Null once the note is cancelled and the invoice is edited
  invoice_item_id uuid REFERENCES public.sales_invoice_items(id) ON DELETE SET NULL,
  sl_no integer NOT NULL,
  description text NOT NULL,
  hsn_sac text NOT NULL,
  -- Null for a rate reduction: only the amount goes down
  quantity numeric,
  unit text,
  rate numeric,
  discount_percent numeric NOT NULL DEFAULT 0,
  gst_rate numeric NOT NULL,
  taxable_value numeric NOT NULL CHECK (taxable_value > 0),
  cgst_amount numeric NOT NULL DEFAULT 0,
  sgst_amount numeric NOT NULL DEFAULT 0,
  igst_amount numeric NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_credit_note_items_note ON public.credit_note_items (credit_note_id);
CREATE INDEX IF NOT EXISTS idx_credit_note_items_invoice_item ON public.credit_note_items (invoice_item_id);
CREATE INDEX IF NOT EXISTS idx_credit_note_items_tenant ON public.credit_note_items (tenant_id);

-- Each business sees only its own; no delete on notes
ALTER TABLE public.credit_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_note_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS credit_notes_select ON public.credit_notes;
DROP POLICY IF EXISTS credit_notes_insert ON public.credit_notes;
DROP POLICY IF EXISTS credit_notes_update ON public.credit_notes;
DROP POLICY IF EXISTS credit_note_items_select ON public.credit_note_items;
DROP POLICY IF EXISTS credit_note_items_insert ON public.credit_note_items;
CREATE POLICY credit_notes_select ON public.credit_notes FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()));
CREATE POLICY credit_notes_insert ON public.credit_notes FOR INSERT TO authenticated
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));
CREATE POLICY credit_notes_update ON public.credit_notes FOR UPDATE TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));
CREATE POLICY credit_note_items_select ON public.credit_note_items FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()));
CREATE POLICY credit_note_items_insert ON public.credit_note_items FOR INSERT TO authenticated
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

-- What active credit notes take off an invoice
CREATE OR REPLACE FUNCTION public.invoice_credited(p_invoice_id uuid)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
  SELECT COALESCE(sum(total_amount), 0) FROM credit_notes WHERE invoice_id = p_invoice_id AND status = 'active'
$function$;

-- Saves a credit note with its lines and gives it the next number, all or nothing.
-- Money already received above the new balance becomes on account.
CREATE OR REPLACE FUNCTION public.save_credit_note(p_tenant_id uuid, p_header jsonb, p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  h credit_notes := jsonb_populate_record(NULL::credit_notes, p_header);
  s sales_invoices;
  v_id uuid;
  v_num int;
  v_start int;
  v_fy text;
  v_number text;
  v_text text;
  v_over numeric;
  a record;
BEGIN
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Enter what to credit on at least one item';
  END IF;

  -- Locked, so two credit notes or a receipt can't use the same balance
  SELECT * INTO s FROM sales_invoices WHERE id = h.invoice_id AND tenant_id = p_tenant_id FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Invoice not found'; END IF;
  IF s.status = 'cancelled' THEN RAISE EXCEPTION 'Invoice % is cancelled', s.invoice_number; END IF;
  IF h.note_date IS NULL OR h.note_date < s.invoice_date THEN
    RAISE EXCEPTION 'The credit note can''t be dated before the invoice';
  END IF;
  IF h.total_amount > s.total_amount - invoice_credited(s.id) THEN
    RAISE EXCEPTION 'Only Rs. % of invoice % is left to credit', s.total_amount - invoice_credited(s.id), s.invoice_number;
  END IF;

  -- Goods returns: on this invoice's challans, made after it, and not credited yet
  IF h.source_return_ids IS NOT NULL THEN
    IF (SELECT count(*) FROM challan_returns r JOIN challans c ON c.id = r.challan_id
        WHERE r.id = ANY (h.source_return_ids) AND r.tenant_id = p_tenant_id
          AND c.tax_invoice_id = s.id AND r.created_at > s.created_at)
       <> (SELECT count(DISTINCT x) FROM unnest(h.source_return_ids) x) THEN
      RAISE EXCEPTION 'A goods return has changed. Reload and try again.';
    END IF;
    SELECT note_number INTO v_text FROM credit_notes
    WHERE tenant_id = p_tenant_id AND status = 'active' AND source_return_ids && h.source_return_ids LIMIT 1;
    IF v_text IS NOT NULL THEN RAISE EXCEPTION 'These goods are already on credit note %', v_text; END IF;
  END IF;

  -- Financial year from the date itself: April to March, written 26-27
  v_start := extract(year FROM h.note_date)::int - CASE WHEN extract(month FROM h.note_date) < 4 THEN 1 ELSE 0 END;
  v_fy := lpad((v_start % 100)::text, 2, '0') || '-' || lpad(((v_start + 1) % 100)::text, 2, '0');
  PERFORM pg_advisory_xact_lock((('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(60)::bigint) # x'E5E5E5E5E5E5'::bigint);
  SELECT COALESCE(max(split_part(note_number, '/', 3)::int), 0) + 1 INTO v_num
  FROM credit_notes WHERE tenant_id = p_tenant_id AND financial_year = v_fy;
  v_number := 'CN/' || v_fy || '/' || lpad(v_num::text, GREATEST(4, length(v_num::text)), '0');

  INSERT INTO credit_notes (
    tenant_id, note_number, financial_year, note_date, invoice_id, customer_id, kind, reason_code, buyer_debit_note_no, notes,
    taxable_value, cgst_amount, sgst_amount, igst_amount, round_off, total_amount, source_return_ids)
  VALUES (
    p_tenant_id, v_number, v_fy, h.note_date, s.id, s.customer_id, h.kind, h.reason_code, h.buyer_debit_note_no, h.notes,
    h.taxable_value, h.cgst_amount, h.sgst_amount, h.igst_amount, h.round_off, h.total_amount, h.source_return_ids)
  RETURNING id INTO v_id;

  INSERT INTO credit_note_items (
    tenant_id, credit_note_id, invoice_item_id, sl_no, description, hsn_sac, quantity, unit, rate,
    discount_percent, gst_rate, taxable_value, cgst_amount, sgst_amount, igst_amount)
  SELECT p_tenant_id, v_id, ii.id, i.sl_no, ii.description, ii.hsn_sac, i.quantity, i.unit, i.rate,
    COALESCE(i.discount_percent, 0), ii.gst_rate, i.taxable_value, i.cgst_amount, i.sgst_amount, i.igst_amount
  FROM jsonb_populate_recordset(NULL::credit_note_items, p_items) i
  JOIN sales_invoice_items ii ON ii.id = i.invoice_item_id AND ii.invoice_id = s.id;
  IF (SELECT count(*) FROM credit_note_items WHERE credit_note_id = v_id) <> jsonb_array_length(p_items) THEN
    RAISE EXCEPTION 'The invoice has changed. Reload and try again.';
  END IF;

  -- No line can be credited beyond what was invoiced on it
  SELECT ii.description INTO v_text
  FROM sales_invoice_items ii
  JOIN credit_note_items ci ON ci.invoice_item_id = ii.id
  JOIN credit_notes n ON n.id = ci.credit_note_id AND n.status = 'active'
  WHERE ii.invoice_id = s.id
  GROUP BY ii.id, ii.description, ii.taxable_value, ii.quantity
  HAVING sum(ci.taxable_value) > ii.taxable_value + 0.005 OR COALESCE(sum(ci.quantity), 0) > ii.quantity + 0.0005
  LIMIT 1;
  IF v_text IS NOT NULL THEN RAISE EXCEPTION '"%" would be credited for more than was invoiced', v_text; END IF;

  -- Paid already: the newest receipts let go of the extra first
  SELECT COALESCE(sum(amount), 0) - (s.total_amount - invoice_credited(s.id)) INTO v_over
  FROM accounting_receipt_allocations WHERE invoice_id = s.id AND tenant_id = p_tenant_id;
  FOR a IN
    SELECT x.id, x.amount FROM accounting_receipt_allocations x JOIN accounting_receipts r ON r.id = x.receipt_id
    WHERE x.invoice_id = s.id AND x.tenant_id = p_tenant_id ORDER BY r.receipt_date DESC, r.receipt_number DESC
  LOOP
    EXIT WHEN v_over <= 0;
    IF a.amount <= v_over THEN
      DELETE FROM accounting_receipt_allocations WHERE id = a.id;
    ELSE
      UPDATE accounting_receipt_allocations SET amount = amount - v_over WHERE id = a.id;
    END IF;
    v_over := v_over - a.amount;
  END LOOP;

  RETURN jsonb_build_object('id', v_id, 'note_number', v_number);
END;
$function$;

-- ── Accounting functions that now count credit notes ─────────────────────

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
    SELECT COALESCE(sum(amount), 0) + invoice_credited(a.invoice_id) INTO v_paid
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

CREATE OR REPLACE FUNCTION public.invoice_take_challans(p_tenant_id uuid, p_invoice_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  v_ids uuid[];
  v_taken text;
  v_customer uuid;
  p payments;
  r accounting_receipts;
  i record;
  v_refs uuid[];
  v_left numeric;
  v_rows jsonb;
BEGIN
  SELECT source_challan_ids, customer_id INTO v_ids, v_customer FROM sales_invoices WHERE id = p_invoice_id AND tenant_id = p_tenant_id;
  IF v_ids IS NULL THEN RETURN; END IF;

  PERFORM 1 FROM challans WHERE id = ANY (v_ids) AND tenant_id = p_tenant_id ORDER BY id FOR UPDATE;
  SELECT 'Challan #' || c.challan_number || ' is already on tax invoice ' || s.invoice_number INTO v_taken
  FROM challans c JOIN sales_invoices s ON s.id = c.tax_invoice_id
  WHERE c.id = ANY (v_ids) AND c.tenant_id = p_tenant_id AND c.tax_invoice_id <> p_invoice_id LIMIT 1;
  IF v_taken IS NOT NULL THEN RAISE EXCEPTION '%', v_taken; END IF;
  UPDATE challans SET tax_invoice_id = p_invoice_id WHERE id = ANY (v_ids) AND tenant_id = p_tenant_id;

  FOR p IN
    SELECT * FROM payments WHERE tenant_id = p_tenant_id AND customer_id = v_customer ORDER BY payment_date, created_at, id
  LOOP
    v_refs := payment_challan_ids(p);
    CONTINUE WHEN NOT (v_refs && v_ids)
      OR EXISTS (SELECT 1 FROM challans WHERE id = ANY (v_refs) AND tenant_id = p_tenant_id AND tax_invoice_id IS NULL);

    r := payment_to_receipt(p_tenant_id, p.id, NULL, true);
    v_left := r.amount;
    v_rows := '[]'::jsonb;
    FOR i IN
      SELECT s.id, s.total_amount - COALESCE((SELECT sum(a.amount) FROM accounting_receipt_allocations a WHERE a.invoice_id = s.id), 0) - invoice_credited(s.id) AS due
      FROM sales_invoices s
      WHERE s.tenant_id = p_tenant_id AND s.status = 'active' AND s.customer_id = v_customer
        AND s.id IN (SELECT tax_invoice_id FROM challans WHERE id = ANY (v_refs))
      ORDER BY s.invoice_date, s.invoice_number
    LOOP
      IF v_left > 0 AND i.due > 0 THEN
        v_rows := v_rows || jsonb_build_object('invoice_id', i.id, 'amount', LEAST(v_left, i.due));
        v_left := v_left - LEAST(v_left, i.due);
      END IF;
    END LOOP;
    PERFORM set_receipt_allocations(p_tenant_id, r.id, v_rows);
  END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sales_invoice_check_receipts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  v_paid numeric;
  v_ids text[];
  v_receipt uuid;
  v_note text;
BEGIN
  -- The credit note was made from this invoice as it is
  SELECT note_number INTO v_note FROM credit_notes WHERE invoice_id = NEW.id AND status = 'active' ORDER BY note_number LIMIT 1;
  -- (deleting a customer only clears customer_id, which is fine)
  IF v_note IS NOT NULL AND (NEW.customer_id IS NOT NULL OR to_jsonb(NEW) - 'customer_id' IS DISTINCT FROM to_jsonb(OLD) - 'customer_id') THEN
    RAISE EXCEPTION 'This invoice has credit note %. Cancel the credit note first.', v_note;
  END IF;

  IF NEW.status = 'cancelled' THEN
    IF OLD.status <> 'cancelled' THEN
      SELECT array_agg(id::text) INTO v_ids FROM challans WHERE tax_invoice_id = NEW.id AND tenant_id = NEW.tenant_id;
      IF v_ids IS NOT NULL THEN
        FOR v_receipt IN
          SELECT id FROM accounting_receipts
          WHERE tenant_id = NEW.tenant_id AND customer_id = NEW.customer_id AND status = 'active' AND auto_moved
            AND from_payment -> 'ref_challan_ids' ?| v_ids
          ORDER BY receipt_number
        LOOP
          PERFORM cancel_receipt(NEW.tenant_id, v_receipt, 'Back in operations: invoice ' || NEW.invoice_number || ' was cancelled', true);
        END LOOP;
        UPDATE challans SET tax_invoice_id = NULL WHERE tax_invoice_id = NEW.id AND tenant_id = NEW.tenant_id;
      END IF;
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

-- Returns one more column, so it has to be made again
DROP FUNCTION IF EXISTS public.accounting_customer_balances(uuid);
CREATE FUNCTION public.accounting_customer_balances(p_tenant_id uuid)
RETURNS TABLE (customer_id uuid, name text, firm_name text, opening numeric, invoiced numeric, credited numeric, received numeric, balance numeric)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
  WITH inv AS (
    SELECT i.customer_id, sum(i.total_amount) t FROM sales_invoices i
    WHERE i.tenant_id = p_tenant_id AND i.status = 'active' GROUP BY 1
  ), cn AS (
    SELECT n.customer_id, sum(n.total_amount) t FROM credit_notes n
    WHERE n.tenant_id = p_tenant_id AND n.status = 'active' GROUP BY 1
  ), rec AS (
    SELECT r.customer_id, sum(r.amount) t FROM accounting_receipts r
    WHERE r.tenant_id = p_tenant_id AND r.status = 'active' GROUP BY 1
  ), ob AS (
    SELECT o.customer_id, sum(CASE WHEN o.balance_type = 'debit' THEN o.amount ELSE -o.amount END) t
    FROM party_opening_balances o WHERE o.tenant_id = p_tenant_id AND o.ledger = 'accounting' GROUP BY 1
  )
  SELECT c.id, c.name::text, c.firm_name::text, COALESCE(ob.t, 0), COALESCE(inv.t, 0), COALESCE(cn.t, 0), COALESCE(rec.t, 0),
    COALESCE(ob.t, 0) + COALESCE(inv.t, 0) - COALESCE(cn.t, 0) - COALESCE(rec.t, 0)
  FROM customers c
  LEFT JOIN inv ON inv.customer_id = c.id
  LEFT JOIN cn ON cn.customer_id = c.id
  LEFT JOIN rec ON rec.customer_id = c.id
  LEFT JOIN ob ON ob.customer_id = c.id
  WHERE c.tenant_id = p_tenant_id AND (c.is_accounting OR inv.t IS NOT NULL OR rec.t IS NOT NULL)
  ORDER BY lower(c.name), c.id;
$function$;

DO $do$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'invoice_credited(uuid)', 'save_credit_note(uuid, jsonb, jsonb)', 'set_receipt_allocations(uuid, uuid, jsonb)',
    'invoice_take_challans(uuid, uuid)', 'accounting_customer_balances(uuid)'] LOOP
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.' || f || ' FROM PUBLIC, anon';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || f || ' TO authenticated, service_role';
  END LOOP;
END $do$;
