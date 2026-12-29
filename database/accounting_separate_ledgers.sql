-- Two separate ledgers. Run after accounting_receipts.sql.
--
-- A challan is in operations until it goes on a tax invoice; from then on only
-- the invoice counts, in accounting. A payment is in one ledger, never both:
-- `payments` is operations, `accounting_receipts` is accounting.
--
-- For a business without tax invoices nothing changes: every total below works
-- as before while challans.tax_invoice_id is empty.

ALTER TABLE public.challans
  ADD COLUMN IF NOT EXISTS tax_invoice_id uuid REFERENCES public.sales_invoices(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_challans_tax_invoice ON public.challans (tax_invoice_id) WHERE tax_invoice_id IS NOT NULL;

ALTER TABLE public.accounting_receipts
  ADD COLUMN IF NOT EXISTS site_id uuid REFERENCES public.sites(id) ON DELETE SET NULL,
  -- The operations payment this receipt was made from, so it can go back
  ADD COLUMN IF NOT EXISTS from_payment jsonb,
  -- Moved by making a tax invoice, not by hand
  ADD COLUMN IF NOT EXISTS auto_moved boolean NOT NULL DEFAULT false;

-- ── Customer totals (operations) ─────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.sync_customer_billed()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.customer_id IS NOT NULL AND OLD.tax_invoice_id IS NULL THEN
    UPDATE customers SET total_billed = total_billed - COALESCE(OLD.total_amount, 0)
    WHERE id = OLD.customer_id;
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.customer_id IS NOT NULL AND NEW.tax_invoice_id IS NULL THEN
    UPDATE customers SET total_billed = total_billed + COALESCE(NEW.total_amount, 0)
    WHERE id = NEW.customer_id;
  END IF;

  -- The challan's goods returns leave and come back with it
  IF TG_OP = 'UPDATE' AND (OLD.tax_invoice_id IS NULL) <> (NEW.tax_invoice_id IS NULL) THEN
    UPDATE customers cu
    SET total_returned = cu.total_returned + CASE WHEN NEW.tax_invoice_id IS NULL THEN r.t ELSE -r.t END
    FROM (SELECT customer_id, sum(COALESCE(total_amount, 0)) t FROM challan_returns WHERE challan_id = NEW.id GROUP BY 1) r
    WHERE cu.id = r.customer_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_customer_returned()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_challan uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.challan_id ELSE NEW.challan_id END;
BEGIN
  IF EXISTS (SELECT 1 FROM challans WHERE id = v_challan AND tax_invoice_id IS NOT NULL) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.customer_id IS NOT NULL THEN
    UPDATE customers SET total_returned = total_returned - COALESCE(OLD.total_amount, 0)
    WHERE id = OLD.customer_id;
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.customer_id IS NOT NULL THEN
    UPDATE customers SET total_returned = total_returned + COALESCE(NEW.total_amount, 0)
    WHERE id = NEW.customer_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$function$;

-- ── Receipts ─────────────────────────────────────────────────────────────

-- Writes one receipt with the next number. p_pay has the fields of a payment;
-- p_from is the operations payment it replaces, or null.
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
    amount, payment_method, reference_no, bank_account_id, bank_label, notes, site_id, from_payment, auto_moved)
  VALUES (
    p_tenant_id, 'R/' || v_fy || '/' || lpad(v_num::text, GREATEST(4, length(v_num::text)), '0'), v_fy,
    p.payment_date, c.id, c.name, c.firm_name, c.gstin,
    p.amount, p.payment_method, h.reference_no, h.bank_account_id, h.bank_label, p.notes, p.site_id, p_from, p_auto)
  RETURNING * INTO r;
  RETURN r;
END;
$function$;

-- The challans an operations payment was made for
CREATE OR REPLACE FUNCTION public.payment_challan_ids(p payments)
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
  SELECT COALESCE(array_agg(DISTINCT x.id), '{}')
  FROM (
    SELECT unnest(p.challan_ids) AS id
    UNION SELECT p.challan_id
    UNION SELECT c.id FROM challans c WHERE c.linked_payment_id = p.id AND c.tenant_id = p.tenant_id
  ) x WHERE x.id IS NOT NULL
$function$;

-- Moves an operations payment to accounting: the payment row goes, a receipt comes
CREATE OR REPLACE FUNCTION public.payment_to_receipt(p_tenant_id uuid, p_payment_id uuid, p_extra jsonb, p_auto boolean)
RETURNS accounting_receipts
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  p payments;
  r accounting_receipts;
  v_refs uuid[];
  v_linked uuid[];
  v_sites uuid[];
BEGIN
  SELECT * INTO p FROM payments WHERE id = p_payment_id AND tenant_id = p_tenant_id FOR UPDATE;
  IF p.id IS NULL THEN RAISE EXCEPTION 'Payment not found'; END IF;
  v_refs := payment_challan_ids(p);
  SELECT COALESCE(array_agg(id), '{}') INTO v_linked FROM challans WHERE linked_payment_id = p.id AND tenant_id = p_tenant_id;
  IF p.site_id IS NULL THEN
    SELECT array_agg(DISTINCT site_id) INTO v_sites FROM challans WHERE id = ANY (v_refs) AND tenant_id = p_tenant_id;
    IF array_length(v_sites, 1) = 1 THEN p.site_id := v_sites[1]; END IF;
  END IF;

  r := accounting_add_receipt(p_tenant_id, to_jsonb(p), p_extra,
    (SELECT to_jsonb(x) FROM payments x WHERE x.id = p.id)
      || jsonb_build_object('ref_challan_ids', to_jsonb(v_refs), 'linked_challan_ids', to_jsonb(v_linked)),
    p_auto);
  DELETE FROM payments WHERE id = p.id AND tenant_id = p_tenant_id;
  RETURN r;
END;
$function$;

-- Cancels a receipt. p_to_operations: the money did come, so put it in the
-- operations ledger. It keeps its number and its invoices are due again.
DROP FUNCTION IF EXISTS public.cancel_receipt(uuid, uuid, text, boolean);
CREATE FUNCTION public.cancel_receipt(p_tenant_id uuid, p_id uuid, p_reason text, p_to_operations boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  r accounting_receipts;
  o payments;
BEGIN
  SELECT * INTO r FROM accounting_receipts WHERE id = p_id AND tenant_id = p_tenant_id FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Receipt not found'; END IF;
  IF r.status = 'cancelled' THEN RAISE EXCEPTION 'This receipt is already cancelled'; END IF;

  DELETE FROM accounting_receipt_allocations WHERE receipt_id = r.id AND tenant_id = p_tenant_id;
  UPDATE accounting_receipts
  SET status = 'cancelled', cancelled_at = now(), cancel_reason = p_reason, updated_at = now()
  WHERE id = r.id;
  IF NOT COALESCE(p_to_operations, false) THEN RETURN; END IF;

  IF r.customer_id IS NULL THEN RAISE EXCEPTION 'Customer not found'; END IF;
  o := jsonb_populate_record(NULL::payments, COALESCE(r.from_payment, '{}'::jsonb));
  -- Whatever it pointed at may be gone by now
  INSERT INTO payments (id, tenant_id, customer_id, amount, payment_date, payment_method, notes, created_at, challan_id, challan_ids, site_id)
  VALUES (
    COALESCE(o.id, gen_random_uuid()), p_tenant_id, r.customer_id, r.amount, r.receipt_date, r.payment_method, r.notes, COALESCE(o.created_at, now()),
    (SELECT id FROM challans WHERE id = o.challan_id AND tenant_id = p_tenant_id),
    (SELECT array_agg(id) FROM challans WHERE id = ANY (o.challan_ids) AND tenant_id = p_tenant_id),
    CASE WHEN r.from_payment IS NULL THEN r.site_id ELSE (SELECT id FROM sites WHERE id = o.site_id AND tenant_id = p_tenant_id) END)
  RETURNING * INTO o;
  UPDATE challans SET linked_payment_id = o.id
  WHERE tenant_id = p_tenant_id AND linked_payment_id IS NULL
    AND id IN (SELECT x::uuid FROM jsonb_array_elements_text(COALESCE(r.from_payment -> 'linked_challan_ids', '[]'::jsonb)) x);
END;
$function$;

-- Makes a receipt, all or nothing: either from new money (p_payment), which is
-- only in accounting, or by moving a payment out of operations (p_receipt.payment_id).
CREATE OR REPLACE FUNCTION public.save_receipt(p_tenant_id uuid, p_receipt jsonb, p_payment jsonb, p_allocations jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  r accounting_receipts;
  v_payment uuid := (p_receipt ->> 'payment_id')::uuid;
  v_challan text;
BEGIN
  IF p_payment IS NOT NULL AND jsonb_typeof(p_payment) = 'object' THEN
    r := accounting_add_receipt(p_tenant_id, p_payment, p_receipt, NULL, false);
  ELSE
    SELECT challan_number INTO v_challan FROM challans
    WHERE linked_payment_id = v_payment AND tenant_id = p_tenant_id AND tax_invoice_id IS NULL LIMIT 1;
    IF v_challan IS NOT NULL THEN
      RAISE EXCEPTION 'This is the payment on challan #%. It moves to accounting when that challan goes on a tax invoice.', v_challan;
    END IF;
    r := payment_to_receipt(p_tenant_id, v_payment, p_receipt, false);
  END IF;
  PERFORM set_receipt_allocations(p_tenant_id, r.id, p_allocations);
  RETURN jsonb_build_object('id', r.id, 'receipt_number', r.receipt_number);
END;
$function$;

-- ── Tax invoices ─────────────────────────────────────────────────────────

-- Takes an invoice's challans out of operations, with every payment whose
-- challans are now all on tax invoices. Those payments are matched to the
-- invoices, oldest first; anything over stays on account.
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
      SELECT s.id, s.total_amount - COALESCE((SELECT sum(a.amount) FROM accounting_receipt_allocations a WHERE a.invoice_id = s.id), 0) AS due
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

CREATE OR REPLACE FUNCTION public.save_sales_invoice(p_tenant_id uuid, p_id uuid, p_header jsonb, p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  h sales_invoices;
  v_id uuid := p_id;
  v_number text;
  v_status text;
  v_fy text;
BEGIN
  h := jsonb_populate_record(NULL::sales_invoices, p_header);

  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Add at least one item';
  END IF;

  IF p_id IS NULL THEN
    -- Holds a lock until this save finishes, so two people can't get one number
    v_number := next_sales_invoice_number(p_tenant_id, h.financial_year);
    INSERT INTO sales_invoices (tenant_id, invoice_number, financial_year, invoice_date, customer_id, buyer_name, place_of_supply_code, source_challan_ids)
    VALUES (p_tenant_id, v_number, h.financial_year, h.invoice_date, h.customer_id, h.buyer_name, h.place_of_supply_code, h.source_challan_ids)
    RETURNING id INTO v_id;
  ELSE
    SELECT invoice_number, status, financial_year INTO v_number, v_status, v_fy
    FROM sales_invoices WHERE id = p_id AND tenant_id = p_tenant_id FOR UPDATE;
    IF v_number IS NULL THEN RAISE EXCEPTION 'Invoice not found'; END IF;
    IF v_status = 'cancelled' THEN RAISE EXCEPTION 'This invoice is cancelled and can''t be changed'; END IF;
    IF v_fy <> h.financial_year THEN RAISE EXCEPTION 'The date must stay in financial year %', v_fy; END IF;
    DELETE FROM sales_invoice_items WHERE invoice_id = p_id AND tenant_id = p_tenant_id;
  END IF;

  UPDATE sales_invoices SET
    invoice_date = h.invoice_date,
    customer_id = h.customer_id,
    buyer_name = h.buyer_name,
    buyer_firm_name = h.buyer_firm_name,
    buyer_gstin = h.buyer_gstin,
    buyer_pan = h.buyer_pan,
    buyer_address_line1 = h.buyer_address_line1,
    buyer_address_line2 = h.buyer_address_line2,
    buyer_city = h.buyer_city,
    buyer_state = h.buyer_state,
    buyer_state_code = h.buyer_state_code,
    buyer_pincode = h.buyer_pincode,
    place_of_supply_code = h.place_of_supply_code,
    is_igst = h.is_igst,
    delivery_note = h.delivery_note,
    payment_terms = h.payment_terms,
    supplier_ref = h.supplier_ref,
    other_references = h.other_references,
    buyer_order_no = h.buyer_order_no,
    buyer_order_date = h.buyer_order_date,
    despatch_doc_no = h.despatch_doc_no,
    delivery_note_date = h.delivery_note_date,
    despatched_through = h.despatched_through,
    destination = h.destination,
    terms_of_delivery = h.terms_of_delivery,
    eway_bill_no = h.eway_bill_no,
    transporter_name = h.transporter_name,
    vehicle_no = h.vehicle_no,
    taxable_value = h.taxable_value,
    cgst_amount = h.cgst_amount,
    sgst_amount = h.sgst_amount,
    igst_amount = h.igst_amount,
    round_off = h.round_off,
    total_amount = h.total_amount,
    notes = h.notes,
    bank_details = h.bank_details,
    updated_at = now()
  WHERE id = v_id AND tenant_id = p_tenant_id;

  INSERT INTO sales_invoice_items (
    tenant_id, invoice_id, sl_no, product_id, description, hsn_sac, quantity, unit, rate,
    taxable_value, discount_percent, gst_rate, cgst_amount, sgst_amount, igst_amount)
  SELECT p_tenant_id, v_id, i.sl_no, i.product_id, i.description, i.hsn_sac, i.quantity, i.unit, i.rate,
    i.taxable_value, i.discount_percent, i.gst_rate, i.cgst_amount, i.sgst_amount, i.igst_amount
  FROM jsonb_populate_recordset(NULL::sales_invoice_items, p_items) i;

  -- A new invoice takes its challans, and the payments made for them, out of operations
  IF p_id IS NULL THEN PERFORM invoice_take_challans(p_tenant_id, v_id); END IF;

  RETURN jsonb_build_object('id', v_id, 'invoice_number', v_number);
END;
$function$;

-- An invoice can't go below what is matched to it. A cancelled one gives its
-- challans back to operations, with the payments that had moved along; other
-- receipts stay in accounting and become on account.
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
BEGIN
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

-- ── Salespeople ──────────────────────────────────────────────────────────

-- Outstanding is operations only. Same as before, plus the tax_invoice_id line.
CREATE OR REPLACE FUNCTION public.salesperson_pending(p_tenant uuid)
RETURNS TABLE(salesperson_id uuid, customer_id uuid, customer_name text, pending numeric, unpaid_challans integer, oldest_unpaid date)
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
  WITH ch AS (
    SELECT c.id, c.customer_id, c.date, c.created_at,
           coalesce(c.total_amount, 0)
             - coalesce((SELECT sum(r.total_amount) FROM challan_returns r WHERE r.challan_id = c.id), 0) AS net,
           coalesce(nullif(c.salesperson_ids, '{}'), nullif(cu.salesperson_ids, '{}'), ARRAY[NULL::uuid]) AS ids,
           cu.total_paid, cu.name AS customer_name
    FROM challans c
    JOIN customers cu ON cu.id = c.customer_id
    WHERE c.tenant_id = p_tenant
      AND c.tax_invoice_id IS NULL
  ),
  alloc AS (
    SELECT ch.*,
           sum(net) OVER (PARTITION BY customer_id ORDER BY date, created_at, id ROWS UNBOUNDED PRECEDING) AS cum
    FROM ch
  ),
  unpaid AS (
    SELECT a.*, greatest(0, least(a.net, a.cum - a.total_paid)) AS owed
    FROM alloc a
  )
  SELECT sp, u.customer_id, max(u.customer_name),
         sum(u.owed / cardinality(u.ids)),
         count(*)::int,
         min(u.date)
  FROM unpaid u, unnest(u.ids) AS sp
  WHERE u.owed > 0
  GROUP BY sp, u.customer_id
$function$;

-- ── Invoices made before this change ─────────────────────────────────────

UPDATE public.challans c SET tax_invoice_id = s.id
FROM public.sales_invoices s
WHERE s.status = 'active' AND c.id = ANY (s.source_challan_ids) AND c.tenant_id = s.tenant_id
  AND c.customer_id = s.customer_id AND c.tax_invoice_id IS NULL;

DO $do$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'accounting_add_receipt(uuid, jsonb, jsonb, jsonb, boolean)', 'payment_challan_ids(payments)',
    'payment_to_receipt(uuid, uuid, jsonb, boolean)', 'cancel_receipt(uuid, uuid, text, boolean)',
    'save_receipt(uuid, jsonb, jsonb, jsonb)', 'invoice_take_challans(uuid, uuid)',
    'save_sales_invoice(uuid, uuid, jsonb, jsonb)'] LOOP
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.' || f || ' FROM PUBLIC, anon';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || f || ' TO authenticated, service_role';
  END LOOP;
END $do$;
