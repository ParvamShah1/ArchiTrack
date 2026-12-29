-- Tax invoices: edit and cancel, and never use an invoice number twice.
-- Additive. Only the accounting module's own table and function are touched.

-- A cancelled invoice stays in the list with its number.
ALTER TABLE public.sales_invoices
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancel_reason text,
  -- Was already on the live table, but missing from accounting_sales_invoices.sql
  ADD COLUMN IF NOT EXISTS source_challan_ids uuid[];

-- The next number is the highest one used + 1, so deleting the latest invoice
-- would hand its number out again. Logged-in users can no longer delete one.
DROP POLICY IF EXISTS sales_invoices_all ON public.sales_invoices;
DROP POLICY IF EXISTS sales_invoices_select ON public.sales_invoices;
DROP POLICY IF EXISTS sales_invoices_insert ON public.sales_invoices;
DROP POLICY IF EXISTS sales_invoices_update ON public.sales_invoices;
CREATE POLICY sales_invoices_select ON public.sales_invoices FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()));
CREATE POLICY sales_invoices_insert ON public.sales_invoices FOR INSERT TO authenticated
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));
CREATE POLICY sales_invoices_update ON public.sales_invoices FOR UPDATE TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

-- Saves an invoice and its lines together, or not at all. p_id NULL = new
-- invoice (gets the next number); otherwise that invoice is replaced and keeps
-- its number. Runs as the caller, so row level security applies.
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
    updated_at = now()
  WHERE id = v_id AND tenant_id = p_tenant_id;

  INSERT INTO sales_invoice_items (
    tenant_id, invoice_id, sl_no, product_id, description, hsn_sac, quantity, unit, rate,
    taxable_value, discount_percent, gst_rate, cgst_amount, sgst_amount, igst_amount)
  SELECT p_tenant_id, v_id, i.sl_no, i.product_id, i.description, i.hsn_sac, i.quantity, i.unit, i.rate,
    i.taxable_value, i.discount_percent, i.gst_rate, i.cgst_amount, i.sgst_amount, i.igst_amount
  FROM jsonb_populate_recordset(NULL::sales_invoice_items, p_items) i;

  RETURN jsonb_build_object('id', v_id, 'invoice_number', v_number);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.save_sales_invoice(uuid, uuid, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_sales_invoice(uuid, uuid, jsonb, jsonb) TO authenticated, service_role;
