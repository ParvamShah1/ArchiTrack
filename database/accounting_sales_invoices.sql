-- Accounting module: product master, sales (tax) invoices, line items, and
-- per-financial-year invoice numbering. Applied to production on 2026-08-08.

-- ============ Product master (drives the HSN + unit + rate dropdowns) ============
CREATE TABLE IF NOT EXISTS accounting_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  hsn_sac text NOT NULL,
  unit text NOT NULL,                       -- UQC code, e.g. NOS, SQF, CBM
  gst_rate numeric NOT NULL DEFAULT 18,     -- total GST %, split into C+S or IGST
  default_rate numeric,                     -- optional default price per unit
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_accounting_products_tenant ON accounting_products (tenant_id);
ALTER TABLE accounting_products ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS accounting_products_all ON accounting_products;
CREATE POLICY accounting_products_all ON accounting_products FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

-- ============ Sales invoices ============
CREATE TABLE IF NOT EXISTS sales_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  invoice_number text NOT NULL,
  financial_year text NOT NULL,             -- '26-27'
  invoice_date date NOT NULL,

  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  -- Buyer snapshot: an issued invoice must never change if the party is edited
  buyer_name text NOT NULL,
  buyer_firm_name text,
  buyer_gstin text,
  buyer_pan text,
  buyer_address_line1 text,
  buyer_address_line2 text,
  buyer_city text,
  buyer_state text,
  buyer_state_code text,
  buyer_pincode text,

  place_of_supply_code text NOT NULL,       -- GST state code
  is_igst boolean NOT NULL DEFAULT false,   -- true when inter-state

  -- Tally-style header fields (all optional)
  delivery_note text,
  payment_terms text,
  supplier_ref text,
  other_references text,
  buyer_order_no text,
  buyer_order_date date,
  despatch_doc_no text,
  delivery_note_date date,
  despatched_through text,
  destination text,
  terms_of_delivery text,
  eway_bill_no text,
  transporter_name text,
  vehicle_no text,

  taxable_value numeric NOT NULL DEFAULT 0,
  cgst_amount numeric NOT NULL DEFAULT 0,
  sgst_amount numeric NOT NULL DEFAULT 0,
  igst_amount numeric NOT NULL DEFAULT 0,
  round_off numeric NOT NULL DEFAULT 0,
  total_amount numeric NOT NULL DEFAULT 0,

  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, invoice_number)
);
CREATE INDEX IF NOT EXISTS idx_sales_invoices_tenant_date ON sales_invoices (tenant_id, invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_sales_invoices_customer ON sales_invoices (tenant_id, customer_id);
ALTER TABLE sales_invoices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sales_invoices_all ON sales_invoices;
CREATE POLICY sales_invoices_all ON sales_invoices FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

-- ============ Invoice line items ============
CREATE TABLE IF NOT EXISTS sales_invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES sales_invoices(id) ON DELETE CASCADE,
  sl_no integer NOT NULL,
  product_id uuid REFERENCES accounting_products(id) ON DELETE SET NULL,
  description text NOT NULL,
  hsn_sac text NOT NULL,
  quantity numeric NOT NULL,
  unit text NOT NULL,
  rate numeric NOT NULL,                    -- price per unit
  taxable_value numeric NOT NULL,           -- quantity × rate (after discount)
  discount_percent numeric NOT NULL DEFAULT 0,
  gst_rate numeric NOT NULL,                -- total GST % for this line
  cgst_amount numeric NOT NULL DEFAULT 0,
  sgst_amount numeric NOT NULL DEFAULT 0,
  igst_amount numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sales_invoice_items_invoice ON sales_invoice_items (invoice_id);
ALTER TABLE sales_invoice_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sales_invoice_items_all ON sales_invoice_items;
CREATE POLICY sales_invoice_items_all ON sales_invoice_items FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

-- ============ Invoice numbering: sequential per tenant per financial year ============
CREATE OR REPLACE FUNCTION public.next_sales_invoice_number(p_tenant_id uuid, p_fy text)
RETURNS text
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  lock_key BIGINT;
  next_num INT;
BEGIN
  -- distinct salt so this lock can't collide with challan/quotation numbering
  lock_key := (('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(60)::bigint) # x'C3C3C3C3C3C3'::bigint;
  PERFORM pg_advisory_xact_lock(lock_key);

  SELECT COALESCE(MAX(split_part(invoice_number, '/', 2)::int), 0) + 1
    INTO next_num
  FROM sales_invoices
  WHERE tenant_id = p_tenant_id AND financial_year = p_fy;

  RETURN p_fy || '/' || lpad(next_num::text, 4, '0');
END;
$function$;

-- Edit, cancel and the delete rule: see sales_invoice_edit_cancel.sql (run after this file).
