-- Returns to suppliers and debit notes. Run after accounting_supplier_payments.sql.
-- Additive: four new tables, their functions, and three accounting functions that
-- now count debit notes. Nothing already saved is changed.
--
-- A return is made from a purchase and takes the goods out of stock. On a purchase
-- in Creditors it lowers that balance. On a purchase that is on a GST bill it
-- changes no money: a debit note does that, in accounting, and never moves stock.

-- ── Goods sent back to a supplier ────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.purchase_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  purchase_id uuid NOT NULL REFERENCES public.purchases(id), -- a purchase with a return can't be deleted
  return_number text NOT NULL,              -- PR-001
  return_date date NOT NULL,
  subtotal numeric NOT NULL DEFAULT 0,
  cgst_amount numeric NOT NULL DEFAULT 0,
  sgst_amount numeric NOT NULL DEFAULT 0,
  total_amount numeric NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  from_stock boolean NOT NULL DEFAULT true, -- false: stock was not changed
  reason text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, return_number)
);
CREATE INDEX IF NOT EXISTS idx_purchase_returns_purchase ON public.purchase_returns (purchase_id);

CREATE TABLE IF NOT EXISTS public.purchase_return_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  return_id uuid NOT NULL REFERENCES public.purchase_returns(id) ON DELETE CASCADE,
  inventory_id uuid REFERENCES public.inventory(id) ON DELETE SET NULL,
  description text NOT NULL,
  quantity numeric NOT NULL CHECK (quantity > 0),
  rate numeric NOT NULL DEFAULT 0,
  amount numeric NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_purchase_return_items_return ON public.purchase_return_items (return_id);
CREATE INDEX IF NOT EXISTS idx_purchase_return_items_inventory ON public.purchase_return_items (inventory_id) WHERE inventory_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_purchase_return_items_tenant ON public.purchase_return_items (tenant_id);

-- ── Debit notes ──────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.debit_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  note_number text NOT NULL,                -- DN/26-27/0001
  financial_year text NOT NULL,
  note_date date NOT NULL,
  bill_id uuid NOT NULL REFERENCES public.purchase_bills(id),
  creditor_id uuid NOT NULL REFERENCES public.creditors(id),
  kind text NOT NULL CHECK (kind IN ('return', 'rate')),
  -- Tally's "Reason for issuing note": 01 return, 02 discount after the sale, 04 correction in invoice, 07 others
  reason_code text NOT NULL CHECK (reason_code IN ('01', '02', '04', '07')),
  -- The supplier's credit note for the same goods. It often comes later
  supplier_note_no text,
  supplier_note_date date,
  notes text,
  taxable_value numeric NOT NULL,
  cgst_amount numeric NOT NULL DEFAULT 0,
  sgst_amount numeric NOT NULL DEFAULT 0,
  igst_amount numeric NOT NULL DEFAULT 0,
  round_off numeric NOT NULL DEFAULT 0,
  total_amount numeric NOT NULL CHECK (total_amount > 0),
  source_return_ids uuid[],                 -- the purchase_returns this note is for
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, note_number)
);
CREATE INDEX IF NOT EXISTS idx_debit_notes_bill ON public.debit_notes (bill_id);
CREATE INDEX IF NOT EXISTS idx_debit_notes_creditor ON public.debit_notes (creditor_id);
CREATE INDEX IF NOT EXISTS idx_debit_notes_date ON public.debit_notes (tenant_id, note_date DESC);
CREATE INDEX IF NOT EXISTS idx_debit_notes_returns ON public.debit_notes USING gin (source_return_ids);

CREATE TABLE IF NOT EXISTS public.debit_note_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  debit_note_id uuid NOT NULL REFERENCES public.debit_notes(id) ON DELETE CASCADE,
  -- Null once the note is cancelled and the bill is edited
  bill_item_id uuid REFERENCES public.purchase_bill_items(id) ON DELETE SET NULL,
  sl_no integer NOT NULL,
  description text NOT NULL,
  hsn_sac text,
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
CREATE INDEX IF NOT EXISTS idx_debit_note_items_note ON public.debit_note_items (debit_note_id);
CREATE INDEX IF NOT EXISTS idx_debit_note_items_bill_item ON public.debit_note_items (bill_item_id);
CREATE INDEX IF NOT EXISTS idx_debit_note_items_tenant ON public.debit_note_items (tenant_id);

-- Each business sees only its own. Debit notes are cancelled, never deleted.
DO $do$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['purchase_returns', 'purchase_return_items', 'debit_notes', 'debit_note_items'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_select', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (tenant_id IN (SELECT get_user_tenant_ids()))', t || '_select', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_insert', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()))', t || '_insert', t);
  END LOOP;
END $do$;
DROP POLICY IF EXISTS purchase_returns_delete ON public.purchase_returns;
CREATE POLICY purchase_returns_delete ON public.purchase_returns FOR DELETE TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()));
DROP POLICY IF EXISTS debit_notes_update ON public.debit_notes;
CREATE POLICY debit_notes_update ON public.debit_notes FOR UPDATE TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

-- ── Save and delete a return ─────────────────────────────────────────────

-- Saves a return, gives it the next number and takes the goods out of stock,
-- all or nothing. p_items: [{ inventory_id, description, quantity, rate, amount }]
CREATE OR REPLACE FUNCTION public.save_purchase_return(p_tenant_id uuid, p_header jsonb, p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  h purchase_returns := jsonb_populate_record(NULL::purchase_returns, p_header);
  p purchases;
  v_id uuid;
  v_num int;
  v_number text;
  v_text text;
  v_stock numeric;
  i record;
BEGIN
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Enter a quantity for at least one item';
  END IF;

  -- Locked, so two returns can't send back the same goods
  SELECT * INTO p FROM purchases WHERE id = h.purchase_id AND tenant_id = p_tenant_id FOR UPDATE;
  IF p.id IS NULL THEN RAISE EXCEPTION 'Purchase not found'; END IF;
  IF h.return_date IS NULL OR h.return_date < p.date THEN
    RAISE EXCEPTION 'The return can''t be dated before the purchase';
  END IF;

  PERFORM pg_advisory_xact_lock((('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(60)::bigint) # x'D7D7D7D7D7D7'::bigint);
  SELECT COALESCE(max(substring(return_number FROM '[0-9]+$')::int), 0) + 1 INTO v_num
  FROM purchase_returns WHERE tenant_id = p_tenant_id;
  v_number := 'PR-' || lpad(v_num::text, GREATEST(3, length(v_num::text)), '0');

  INSERT INTO purchase_returns (tenant_id, purchase_id, return_number, return_date, subtotal, cgst_amount, sgst_amount, total_amount, from_stock, reason, created_by)
  VALUES (p_tenant_id, p.id, v_number, h.return_date, COALESCE(h.subtotal, 0), COALESCE(h.cgst_amount, 0), COALESCE(h.sgst_amount, 0),
    COALESCE(h.total_amount, 0), COALESCE(h.from_stock, true), h.reason, auth.uid())
  RETURNING id INTO v_id;
  INSERT INTO purchase_return_items (tenant_id, return_id, inventory_id, description, quantity, rate, amount)
  SELECT p_tenant_id, v_id, x.inventory_id, x.description, x.quantity, COALESCE(x.rate, 0), COALESCE(x.amount, 0)
  FROM jsonb_populate_recordset(NULL::purchase_return_items, p_items) x;

  -- Nothing can go back that didn't come on this purchase
  SELECT r.description INTO v_text
  FROM (
    SELECT x.inventory_id, lower(btrim(x.description)) AS name, min(x.description) AS description, sum(x.quantity) AS quantity
    FROM purchase_return_items x JOIN purchase_returns pr ON pr.id = x.return_id
    WHERE pr.purchase_id = p.id
    GROUP BY 1, 2
  ) r
  WHERE r.quantity > COALESCE((
    SELECT sum(b.quantity) FROM purchase_items b
    WHERE b.purchase_id = p.id AND b.inventory_id IS NOT DISTINCT FROM r.inventory_id
      AND lower(btrim(b.description)) = r.name), 0) + 0.0005
  LIMIT 1;
  IF v_text IS NOT NULL THEN RAISE EXCEPTION 'More of "%" would go back than was bought', v_text; END IF;
  IF (SELECT sum(total_amount) FROM purchase_returns WHERE purchase_id = p.id) > round(p.total_amount, 2) + 0.005 THEN
    RAISE EXCEPTION 'The returns would come to more than the purchase';
  END IF;

  IF COALESCE(h.from_stock, true) THEN
    FOR i IN
      SELECT inventory_id, min(description) AS description, sum(quantity) AS quantity
      FROM purchase_return_items WHERE return_id = v_id AND inventory_id IS NOT NULL GROUP BY inventory_id ORDER BY inventory_id
    LOOP
      UPDATE inventory SET quantity = quantity - i.quantity, updated_at = now()
      WHERE id = i.inventory_id AND tenant_id = p_tenant_id RETURNING quantity INTO v_stock;
      IF NOT FOUND THEN RAISE EXCEPTION '"%" is no longer in inventory', i.description; END IF;
      IF v_stock < 0 THEN
        RAISE EXCEPTION 'Only % of "%" is in stock', trim_scale(GREATEST(v_stock + i.quantity, 0)), i.description;
      END IF;
    END LOOP;
  END IF;

  RETURN jsonb_build_object('id', v_id, 'return_number', v_number);
END;
$function$;

-- Deletes a return and puts its goods back in stock
CREATE OR REPLACE FUNCTION public.delete_purchase_return(p_tenant_id uuid, p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  r purchase_returns;
  v_note text;
BEGIN
  SELECT * INTO r FROM purchase_returns WHERE id = p_id AND tenant_id = p_tenant_id;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Return not found'; END IF;
  -- The bill first, as save_debit_note does, so a note can't be made meanwhile
  PERFORM 1 FROM purchase_bills WHERE id = (SELECT purchase_bill_id FROM purchases WHERE id = r.purchase_id) FOR UPDATE;
  SELECT note_number INTO v_note FROM debit_notes
  WHERE tenant_id = p_tenant_id AND status = 'active' AND source_return_ids @> ARRAY[r.id] LIMIT 1;
  IF v_note IS NOT NULL THEN RAISE EXCEPTION 'This return is on debit note %. Cancel that debit note first.', v_note; END IF;

  IF r.from_stock THEN
    UPDATE inventory v SET quantity = v.quantity + i.q, updated_at = now()
    FROM (SELECT inventory_id, sum(quantity) q FROM purchase_return_items WHERE return_id = r.id AND inventory_id IS NOT NULL GROUP BY 1) i
    WHERE v.id = i.inventory_id AND v.tenant_id = p_tenant_id;
  END IF;
  DELETE FROM purchase_returns WHERE id = r.id;
  -- Gone already: undo the stock change above
  IF NOT FOUND THEN RAISE EXCEPTION 'Return not found'; END IF;
END;
$function$;

-- ── Save a debit note ────────────────────────────────────────────────────

-- What active debit notes take off a bill
CREATE OR REPLACE FUNCTION public.bill_debited(p_bill_id uuid)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
  SELECT COALESCE(sum(total_amount), 0) FROM debit_notes WHERE bill_id = p_bill_id AND status = 'active'
$function$;

-- Saves a debit note with its lines and gives it the next number, all or nothing.
-- Money already paid above the new balance becomes on account.
CREATE OR REPLACE FUNCTION public.save_debit_note(p_tenant_id uuid, p_header jsonb, p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  h debit_notes := jsonb_populate_record(NULL::debit_notes, p_header);
  s purchase_bills;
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
    RAISE EXCEPTION 'Enter what to take off on at least one item';
  END IF;

  -- Locked, so two debit notes or a payment can't use the same balance
  SELECT * INTO s FROM purchase_bills WHERE id = h.bill_id AND tenant_id = p_tenant_id FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Bill not found'; END IF;
  IF s.status = 'cancelled' THEN RAISE EXCEPTION 'Bill % is cancelled', s.entry_number; END IF;
  IF h.note_date IS NULL OR h.note_date < s.supplier_invoice_date THEN
    RAISE EXCEPTION 'The debit note can''t be dated before the supplier''s bill';
  END IF;
  IF h.total_amount > s.total_amount - bill_debited(s.id) THEN
    RAISE EXCEPTION 'Only Rs. % of bill % is left to debit', s.total_amount - bill_debited(s.id), s.entry_number;
  END IF;

  -- Goods sent back: on this bill's purchases, and not on a debit note yet
  IF h.source_return_ids IS NOT NULL THEN
    IF (SELECT count(*) FROM purchase_returns r JOIN purchases p ON p.id = r.purchase_id
        WHERE r.id = ANY (h.source_return_ids) AND r.tenant_id = p_tenant_id AND p.purchase_bill_id = s.id)
       <> (SELECT count(DISTINCT x) FROM unnest(h.source_return_ids) x) THEN
      RAISE EXCEPTION 'A return has changed. Reload and try again.';
    END IF;
    SELECT note_number INTO v_text FROM debit_notes
    WHERE tenant_id = p_tenant_id AND status = 'active' AND source_return_ids && h.source_return_ids LIMIT 1;
    IF v_text IS NOT NULL THEN RAISE EXCEPTION 'These goods are already on debit note %', v_text; END IF;
  END IF;

  -- Financial year from the date itself: April to March, written 26-27
  v_start := extract(year FROM h.note_date)::int - CASE WHEN extract(month FROM h.note_date) < 4 THEN 1 ELSE 0 END;
  v_fy := lpad((v_start % 100)::text, 2, '0') || '-' || lpad(((v_start + 1) % 100)::text, 2, '0');
  PERFORM pg_advisory_xact_lock((('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(60)::bigint) # x'D9D9D9D9D9D9'::bigint);
  SELECT COALESCE(max(split_part(note_number, '/', 3)::int), 0) + 1 INTO v_num
  FROM debit_notes WHERE tenant_id = p_tenant_id AND financial_year = v_fy;
  v_number := 'DN/' || v_fy || '/' || lpad(v_num::text, GREATEST(4, length(v_num::text)), '0');

  INSERT INTO debit_notes (
    tenant_id, note_number, financial_year, note_date, bill_id, creditor_id, kind, reason_code, supplier_note_no, supplier_note_date, notes,
    taxable_value, cgst_amount, sgst_amount, igst_amount, round_off, total_amount, source_return_ids)
  VALUES (
    p_tenant_id, v_number, v_fy, h.note_date, s.id, s.creditor_id, h.kind, h.reason_code, h.supplier_note_no, h.supplier_note_date, h.notes,
    h.taxable_value, h.cgst_amount, h.sgst_amount, h.igst_amount, h.round_off, h.total_amount, h.source_return_ids)
  RETURNING id INTO v_id;

  INSERT INTO debit_note_items (
    tenant_id, debit_note_id, bill_item_id, sl_no, description, hsn_sac, quantity, unit, rate,
    discount_percent, gst_rate, taxable_value, cgst_amount, sgst_amount, igst_amount)
  SELECT p_tenant_id, v_id, ii.id, i.sl_no, ii.description, ii.hsn_sac, i.quantity, i.unit, i.rate,
    COALESCE(i.discount_percent, 0), ii.gst_rate, i.taxable_value, i.cgst_amount, i.sgst_amount, i.igst_amount
  FROM jsonb_populate_recordset(NULL::debit_note_items, p_items) i
  JOIN purchase_bill_items ii ON ii.id = i.bill_item_id AND ii.bill_id = s.id;
  IF (SELECT count(*) FROM debit_note_items WHERE debit_note_id = v_id) <> jsonb_array_length(p_items) THEN
    RAISE EXCEPTION 'The bill has changed. Reload and try again.';
  END IF;

  -- No line can go down by more than was billed on it
  SELECT ii.description INTO v_text
  FROM purchase_bill_items ii
  JOIN debit_note_items ci ON ci.bill_item_id = ii.id
  JOIN debit_notes n ON n.id = ci.debit_note_id AND n.status = 'active'
  WHERE ii.bill_id = s.id
  GROUP BY ii.id, ii.description, ii.taxable_value, ii.quantity
  HAVING sum(ci.taxable_value) > ii.taxable_value + 0.005 OR COALESCE(sum(ci.quantity), 0) > ii.quantity + 0.0005
  LIMIT 1;
  IF v_text IS NOT NULL THEN RAISE EXCEPTION '"%" would go down by more than was billed', v_text; END IF;

  -- Paid already: the newest payments let go of the extra first
  SELECT COALESCE(sum(amount), 0) - (s.total_amount - bill_debited(s.id)) INTO v_over
  FROM supplier_payment_allocations WHERE bill_id = s.id AND tenant_id = p_tenant_id;
  FOR a IN
    SELECT x.id, x.amount FROM supplier_payment_allocations x JOIN supplier_payments r ON r.id = x.payment_id
    WHERE x.bill_id = s.id AND x.tenant_id = p_tenant_id ORDER BY r.payment_date DESC, r.voucher_number DESC
  LOOP
    EXIT WHEN v_over <= 0;
    IF a.amount <= v_over THEN
      DELETE FROM supplier_payment_allocations WHERE id = a.id;
    ELSE
      UPDATE supplier_payment_allocations SET amount = amount - v_over WHERE id = a.id;
    END IF;
    v_over := v_over - a.amount;
  END LOOP;

  RETURN jsonb_build_object('id', v_id, 'note_number', v_number);
END;
$function$;

-- ── Accounting functions that now count debit notes ──────────────────────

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
    SELECT COALESCE(sum(amount), 0) + bill_debited(b.id) INTO v_paid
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

CREATE OR REPLACE FUNCTION public.purchase_bill_check_payments()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  v_paid numeric;
  v_note text;
BEGIN
  -- The debit note was made from this bill as it is
  SELECT note_number INTO v_note FROM debit_notes WHERE bill_id = NEW.id AND status = 'active' ORDER BY note_number LIMIT 1;
  IF v_note IS NOT NULL THEN
    RAISE EXCEPTION 'This bill has debit note %. Cancel the debit note first.', v_note;
  END IF;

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

-- Returns one more column, so it has to be made again
DROP FUNCTION IF EXISTS public.accounting_supplier_balances(uuid);
CREATE FUNCTION public.accounting_supplier_balances(p_tenant_id uuid)
RETURNS TABLE (creditor_id uuid, name text, firm_name text, opening numeric, billed numeric, debited numeric, paid numeric, balance numeric)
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
  ), dn AS (
    SELECT n.creditor_id, sum(n.total_amount) t FROM debit_notes n
    WHERE n.tenant_id = p_tenant_id AND n.status = 'active' GROUP BY 1
  ), sup AS (
    SELECT c.id, c.name::text AS name, c.firm_name::text AS firm_name,
      CASE c.accounting_ob_type WHEN 'credit' THEN c.accounting_ob_amount WHEN 'debit' THEN -c.accounting_ob_amount ELSE 0 END AS opening,
      COALESCE(bill.t, 0) AS billed, COALESCE(dn.t, 0) AS debited, COALESCE(pay.t, 0) AS paid
    FROM creditors c
    LEFT JOIN bill ON bill.creditor_id = c.id
    LEFT JOIN dn ON dn.creditor_id = c.id
    LEFT JOIN pay ON pay.creditor_id = c.id
    WHERE c.tenant_id = p_tenant_id AND (c.is_accounting OR bill.t IS NOT NULL OR pay.t IS NOT NULL)
  )
  SELECT s.id, s.name, s.firm_name, COALESCE(s.opening, 0), s.billed, s.debited, s.paid,
    COALESCE(s.opening, 0) + s.billed - s.debited - s.paid
  FROM sup s ORDER BY lower(s.name), s.id;
$function$;

DO $do$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'save_purchase_return(uuid, jsonb, jsonb)', 'delete_purchase_return(uuid, uuid)', 'bill_debited(uuid)',
    'save_debit_note(uuid, jsonb, jsonb)', 'set_supplier_payment_allocations(uuid, uuid, jsonb)',
    'accounting_supplier_balances(uuid)'] LOOP
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.' || f || ' FROM PUBLIC, anon';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || f || ' TO authenticated, service_role';
  END LOOP;
END $do$;
