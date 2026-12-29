'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId, getTenant } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { permissionError } from '@/lib/permission-guard'
import { hasModule } from './modules'
import { MODULES } from '@/lib/modules'
import {
  financialYearOf, isInterState, computeInvoiceLine, summariseInvoice, stateCodeFromGstin, isGstRate,
  UNREGISTERED_ADDRESS_LIMIT, cleanShipTo,
} from '@/lib/gst'

// Module on, and this member may do `permission` (lib/permissions.js)
async function guard(permission = 'accounting.view') {
  if (!(await hasModule(MODULES.ACCOUNTING))) {
    return { error: 'The accounting module is not enabled for your business' }
  }
  const denied = await permissionError(permission)
  return denied ? { error: denied } : null
}

const PAGE_SIZE = 50

export async function getSalesInvoices({ page = 1 } = {}) {
  if (await guard()) return { data: [], page: 1, hasMore: false }

  const supabase = await createClient()
  const tenantId = await getTenantId()
  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * PAGE_SIZE

  const { data, error } = await supabase
    .from('sales_invoices')
    .select('id, invoice_number, invoice_date, buyer_name, buyer_firm_name, buyer_gstin, total_amount, is_igst, status')
    .eq('tenant_id', tenantId)
    .order('invoice_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, from + PAGE_SIZE) // one extra row = there is a next page

  if (error) {
    console.error('Error fetching sales invoices:', error)
    return { data: [], page: safePage, hasMore: false }
  }
  return { data: (data || []).slice(0, PAGE_SIZE), page: safePage, hasMore: (data || []).length > PAGE_SIZE }
}

export async function getSalesInvoice(id) {
  if (await guard()) return null

  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('sales_invoices')
    .select('*, sales_invoice_items(*)')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .single()

  if (error) {
    console.error('Error fetching sales invoice:', error)
    return null
  }
  // Items in entry order
  data.sales_invoice_items = (data.sales_invoice_items || []).sort((a, b) => a.sl_no - b.sl_no)
  return data
}

// Accounting-enabled customers only — a tax invoice needs GST party details
export async function getAccountingCustomers() {
  if (await guard()) return []

  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('customers')
    .select('id, name, firm_name, gstin, pan, address_line1, address_line2, city, state, state_code, pincode, phone')
    .eq('tenant_id', tenantId)
    .eq('is_accounting', true)
    .order('name')

  if (error) {
    console.error('Error fetching accounting customers:', error)
    return []
  }
  return data || []
}

/**
 * Challans of a customer, with items, for building a tax invoice from them.
 * Flags any challan already used on a previous invoice so the user can be
 * warned before invoicing it twice.
 */
export async function getCustomerChallansForInvoice(customerId) {
  if (await guard()) return []

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId || !customerId) return []

  const { data: challans, error } = await supabase
    .from('challans')
    .select(`
      id, challan_number, date, total_amount, subtotal, transport_charges, labour_charges,
      cgst_amount, sgst_amount, igst_amount, lumpsum_discount,
      challan_items(description, quantity, pending_quantity, rate, rate_unit, amount, discount_type, discount_value, inventory_id),
      challan_returns(challan_return_items(inventory_id, description, quantity))
    `)
    .eq('tenant_id', tenantId)
    .eq('customer_id', customerId)
    .order('date', { ascending: false })
    .limit(200)

  if (error) {
    console.error('Error fetching customer challans:', error)
    return []
  }

  // Which of these were already pulled into an invoice?
  const { data: invoices } = await supabase
    .from('sales_invoices')
    .select('invoice_number, source_challan_ids')
    .eq('tenant_id', tenantId)
    .eq('status', 'active')
    .not('source_challan_ids', 'is', null)

  const usedBy = new Map()
  for (const inv of invoices || []) {
    for (const cid of inv.source_challan_ids || []) {
      if (!usedBy.has(cid)) usedBy.set(cid, inv.invoice_number)
    }
  }

  // An opening balance is kept as a challan with nothing on it: not a sale
  return (challans || [])
    .filter(c => (c.challan_items || []).length > 0 || Number(c.transport_charges) > 0 || Number(c.labour_charges) > 0)
    .map(c => ({ ...c, invoiced_on: usedBy.get(c.id) || null }))
}

/** A customer's sites, to fill "Ship to" from. */
export async function getShipToSites(customerId) {
  if (await guard()) return []

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId || !customerId) return []

  const { data, error } = await supabase
    .from('sites')
    .select('id, address, flat_number')
    .eq('tenant_id', tenantId)
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false })
  if (error) {
    console.error('Error fetching sites for ship to:', error)
    return []
  }
  return (data || [])
    .map(s => ({ id: s.id, address: [s.flat_number, s.address].map(v => String(v || '').trim()).filter(Boolean).join(', ') }))
    .filter(s => s.address)
}

const text = (v) => String(v ?? '').trim() || null

/**
 * Everything saved for an invoice, worked out here from what was typed: never
 * trust totals from the browser. Returns { header, items } or { error }.
 */
async function buildInvoice(supabase, tenantId, payload, current = null) {
  const items = Array.isArray(payload?.items) ? payload.items : []
  if (items.length === 0) return { error: 'Add at least one item' }
  if (!payload?.customer_id) return { error: 'Select a customer' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(payload?.invoice_date || ''))) return { error: 'Invoice date is required' }

  // Buyer snapshot: an issued invoice must not change when the customer is edited
  const { data: customer, error: custErr } = await supabase
    .from('customers')
    .select('*')
    .eq('id', payload.customer_id)
    .eq('tenant_id', tenantId)
    .single()
  if (custErr || !customer) return { error: 'Customer not found' }
  if (!customer.is_accounting) return { error: 'This customer is not enabled for accounting' }

  // Seller state: from the tenant's own GSTIN
  const tenant = await getTenant()
  const sellerStateCode = stateCodeFromGstin(tenant?.gstin)
  if (!sellerStateCode) {
    return { error: 'Your business GSTIN is missing or invalid. Set it in Settings before raising invoices.' }
  }

  const placeOfSupply = payload.place_of_supply_code || customer.state_code
  if (!placeOfSupply) return { error: 'Place of supply is required' }
  const igst = isInterState(sellerStateCode, placeOfSupply)

  const cleanItems = items.map((it, idx) => ({
    sl_no: idx + 1,
    product_id: it.product_id || null,
    description: String(it.description || '').trim(),
    hsn_sac: String(it.hsn_sac || '').trim(),
    quantity: Number(it.quantity),
    unit: it.unit || 'NOS',
    rate: Number(it.rate),
    discount_percent: Number(it.discount_percent) || 0,
    gst_rate: Number(it.gst_rate),
  }))
  for (const i of cleanItems) {
    const where = `Item ${i.sl_no}${i.description ? ` (${i.description})` : ''}`
    if (!i.description) return { error: `${where} needs a description` }
    if (!/^[0-9]{4,8}$/.test(i.hsn_sac)) return { error: `${where}: HSN/SAC must be 4 to 8 digits` }
    if (!Number.isFinite(i.quantity) || i.quantity <= 0) return { error: `${where} needs a quantity above zero` }
    if (!Number.isFinite(i.rate) || i.rate < 0) return { error: `${where}: the rate can't be below zero` }
    if (i.discount_percent < 0 || i.discount_percent > 100) return { error: `${where}: the discount must be between 0 and 100%` }
    if (!isGstRate(i.gst_rate)) return { error: `${where}: select a valid GST rate` }
  }

  // Only this customer's own challans can be linked
  let sourceIds = [...new Set(Array.isArray(payload.source_challan_ids) ? payload.source_challan_ids : [])]
  if (sourceIds.length) {
    const { data: own, error } = await supabase
      .from('challans')
      .select('id')
      .eq('tenant_id', tenantId)
      .eq('customer_id', customer.id)
      .in('id', sourceIds)
    if (error) return { error: error.message }
    sourceIds = (own || []).map(c => c.id)
  }

  const totals = summariseInvoice(cleanItems, igst)
  if (totals.total_amount <= 0) return { error: 'The invoice total must be above zero. Enter the rates.' }
  if (!customer.gstin && totals.total_amount >= UNREGISTERED_ADDRESS_LIMIT
    && !(customer.address_line1 && customer.city && customer.pincode)) {
    return { error: `This invoice is ₹${UNREGISTERED_ADDRESS_LIMIT.toLocaleString('en-IN')} or more and the customer has no GSTIN, so it needs their address, city and pincode. Add them in Edit customer.` }
  }

  const { shipTo, error: shipError } = cleanShipTo(payload.ship_to)
  if (shipError) return { error: shipError }

  // Bank details are copied onto the invoice, so removing the account later
  // doesn't change it. 'keep' = the ones already on the invoice being edited.
  let bank_details = null
  if (payload.bank_account_id === 'keep') {
    bank_details = current?.bank_details || null
  } else if (payload.bank_account_id) {
    const { data: bank, error } = await supabase
      .from('tenant_bank_accounts')
      .select('id, account_holder, bank_name, account_number, ifsc, branch')
      .eq('id', payload.bank_account_id)
      .eq('tenant_id', tenantId)
      .maybeSingle()
    if (error) return { error: error.message }
    if (!bank) return { error: 'That bank account is no longer in Settings. Pick another one.' }
    bank_details = bank
  }

  return {
    header: {
      financial_year: financialYearOf(payload.invoice_date),
      invoice_date: payload.invoice_date,
      customer_id: customer.id,
      buyer_name: customer.name,
      buyer_firm_name: customer.firm_name,
      buyer_gstin: customer.gstin,
      buyer_pan: customer.pan,
      buyer_address_line1: customer.address_line1,
      buyer_address_line2: customer.address_line2,
      buyer_city: customer.city,
      buyer_state: customer.state,
      buyer_state_code: customer.state_code,
      buyer_pincode: customer.pincode,
      place_of_supply_code: placeOfSupply,
      is_igst: igst,
      delivery_note: text(payload.delivery_note),
      payment_terms: text(payload.payment_terms),
      supplier_ref: text(payload.supplier_ref),
      other_references: text(payload.other_references),
      buyer_order_no: text(payload.buyer_order_no),
      buyer_order_date: payload.buyer_order_date || null,
      despatch_doc_no: text(payload.despatch_doc_no),
      delivery_note_date: payload.delivery_note_date || null,
      despatched_through: text(payload.despatched_through),
      destination: text(payload.destination),
      terms_of_delivery: text(payload.terms_of_delivery),
      eway_bill_no: text(payload.eway_bill_no),
      transporter_name: text(payload.transporter_name),
      vehicle_no: text(payload.vehicle_no),
      taxable_value: totals.taxable_value,
      cgst_amount: totals.cgst_amount,
      sgst_amount: totals.sgst_amount,
      igst_amount: totals.igst_amount,
      round_off: totals.round_off,
      total_amount: totals.total_amount,
      notes: text(payload.notes),
      bank_details,
      ship_to: shipTo,
      source_challan_ids: sourceIds.length ? sourceIds : null,
    },
    items: cleanItems.map(i => ({ ...i, ...computeInvoiceLine(i, igst) })),
  }
}

// Invoice and lines are saved together in the database, which also gives a new
// invoice its number (database/sales_invoice_edit_cancel.sql).
async function saveInvoice(id, payload, current = null) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const built = await buildInvoice(supabase, tenantId, payload, current)
  if (built.error) return { error: built.error }

  const { data, error } = await supabase.rpc('save_sales_invoice', {
    p_tenant_id: tenantId, p_id: id, p_header: built.header, p_items: built.items,
  })
  if (error) return { error: error.message }

  revalidatePath('/dashboard/accounting/sales')
  revalidatePath(`/dashboard/accounting/sales/${data.id}`)
  return { success: true, id: data.id, invoice_number: data.invoice_number }
}

export async function createSalesInvoice(payload) {
  const denied = await guard('accounting.create')
  if (denied) return denied
  return saveInvoice(null, payload)
}

/**
 * Change an invoice. Number, customer and linked challans stay; the buyer's
 * details are read again, so a corrected GSTIN or address comes through.
 */
export async function updateSalesInvoice(id, payload) {
  const denied = await guard('accounting.edit')
  if (denied) return denied
  const current = await getSalesInvoice(id)
  if (!current) return { error: 'Invoice not found' }
  return saveInvoice(id, { ...payload, customer_id: current.customer_id, source_challan_ids: [] }, current)
}

/** Cancel an invoice. It stays in the list with its number, so no number goes missing or is used twice. */
export async function cancelSalesInvoice(id, reason) {
  const denied = await guard('accounting.cancel')
  if (denied) return denied
  const why = text(reason)?.slice(0, 200)
  if (!why) return { error: 'Enter why this invoice is cancelled' }

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const now = new Date().toISOString()
  const { data, error } = await supabase
    .from('sales_invoices')
    .update({ status: 'cancelled', cancelled_at: now, cancel_reason: why, updated_at: now })
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .eq('status', 'active')
    .select('id')
  if (error) return { error: error.message }
  if (!data?.length) return { error: 'This invoice is already cancelled' }

  revalidatePath('/dashboard/accounting/sales')
  revalidatePath(`/dashboard/accounting/sales/${id}`)
  return { success: true }
}
