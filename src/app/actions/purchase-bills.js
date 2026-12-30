'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId, getTenant } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { permissionError } from '@/lib/permission-guard'
import { hasModule } from './modules'
import { MODULES } from '@/lib/modules'
import {
  financialYearOf, isInterState, computeInvoiceLine, stateCodeFromGstin, stateNameFromCode, isGstRate,
} from '@/lib/gst'
import { BILL_DETAILS, billTotals } from '@/lib/purchase-bill'
import { loadPurchaseReturns } from '@/lib/purchase-returns'

async function guard(permission = 'accounting.view') {
  if (!(await hasModule(MODULES.ACCOUNTING))) {
    return { error: 'The accounting module is not enabled for your business' }
  }
  const denied = await permissionError(permission)
  return denied ? { error: denied } : null
}

const PAGE_SIZE = 50
const text = (v, max = 200) => String(v ?? '').trim().slice(0, max) || null
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''))

export async function getPurchaseBills({ page = 1 } = {}) {
  const denied = await guard()
  if (denied) return { data: [], page: 1, hasMore: false, error: denied.error }
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * PAGE_SIZE

  const { data, error } = await supabase
    .from('purchase_bills')
    .select('id, entry_number, entry_date, supplier_invoice_no, supplier_invoice_date, supplier_name, supplier_firm_name, supplier_gstin, total_amount, due_date, is_igst, status')
    .eq('tenant_id', tenantId)
    .order('entry_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, from + PAGE_SIZE) // one extra row = there is a next page
  if (error) {
    console.error('Error fetching purchase bills:', error)
    return { data: [], page: safePage, hasMore: false, error: 'The bills could not be loaded. Reload the page.' }
  }
  return { data: data.slice(0, PAGE_SIZE), page: safePage, hasMore: data.length > PAGE_SIZE }
}

export async function getPurchaseBill(id) {
  if (await guard()) return null
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const { data, error } = await supabase
    .from('purchase_bills')
    .select('*, purchase_bill_items(*), purchases(id, purchase_number, date, total_amount)')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .maybeSingle()
  if (error) console.error('Error fetching purchase bill:', error)
  if (!data) return null
  data.purchase_bill_items = (data.purchase_bill_items || []).sort((a, b) => a.sl_no - b.sl_no)
  return data
}

/** Suppliers ticked for accounting. */
export async function getAccountingSuppliers() {
  if (await guard()) return []
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const { data, error } = await supabase
    .from('creditors')
    .select('id, name, firm_name, gstin, pan, address_line1, address_line2, city, state, state_code, pincode, credit_days')
    .eq('tenant_id', tenantId)
    .eq('is_accounting', true)
    .order('name')
  if (error) {
    console.error('Error fetching accounting suppliers:', error)
    return []
  }
  return data || []
}

/** A supplier's purchases that are not on a GST bill yet: { data } or { error }. */
export async function getUnbilledPurchases(creditorId) {
  const denied = await guard('accounting.create')
  if (denied) return denied
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId || !creditorId) return { data: [] }
  const { data, error } = await supabase
    .from('purchases')
    .select('id, purchase_number, date, total_amount, cgst_percentage, sgst_percentage, transport_charges, tax_includes_charges, rates_pending, purchase_items(description, quantity, rate, created_at)')
    .eq('tenant_id', tenantId)
    .eq('creditor_id', creditorId)
    .is('purchase_bill_id', null)
    .order('date', { ascending: false })
    .limit(200)
  if (error) {
    console.error('Error fetching unbilled purchases:', error)
    return { error: 'The purchases could not be loaded. Pick the supplier again.' }
  }
  const returns = await loadPurchaseReturns(supabase, tenantId, { purchaseIds: data.map(p => p.id) })
  if (returns.error) return { error: returns.error }
  return { data: data.map(p => ({ ...p, returns: returns.data.filter(r => r.purchase_id === p.id).map(r => ({ items: r.items })) })) }
}

/** The purchase "Make GST bill" was pressed on, with its supplier. */
export async function getPurchaseForBill(id) {
  if (await guard('accounting.create')) return null
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const { data, error } = await supabase
    .from('purchases')
    .select('id, creditor_id, creditor:creditors(id, name, is_accounting), purchase_bill:purchase_bills(id, entry_number)')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .maybeSingle()
  if (error) console.error('Error fetching purchase for bill:', error)
  return data || null
}

/** Everything saved for a bill, worked out here: never trust totals from the browser. */
async function buildBill(supabase, tenantId, payload) {
  const items = Array.isArray(payload?.items) ? payload.items : []
  if (!payload?.creditor_id) return { error: 'Select a supplier' }
  if (!isDate(payload.entry_date)) return { error: 'Enter the entry date' }
  if (!isDate(payload.supplier_invoice_date)) return { error: "Enter the date on the supplier's bill" }
  if (payload.supplier_invoice_date > payload.entry_date) return { error: "The supplier's bill date can't be after the entry date" }
  if (payload.due_date && !isDate(payload.due_date)) return { error: 'Enter a valid due date' }
  if (payload.due_date && payload.due_date < payload.supplier_invoice_date) return { error: "The due date can't be before the bill date" }
  if (items.length === 0) return { error: 'Add at least one item' }

  const { data: supplier, error: sErr } = await supabase
    .from('creditors')
    .select('*')
    .eq('id', payload.creditor_id)
    .eq('tenant_id', tenantId)
    .maybeSingle()
  if (sErr) return { error: sErr.message }
  if (!supplier) return { error: 'Supplier not found' }
  if (!supplier.is_accounting) return { error: 'This supplier is not enabled for accounting' }
  if (!supplier.state_code) return { error: "Add the supplier's state in Edit Creditor" }

  const tenant = await getTenant()
  if (!stateCodeFromGstin(tenant?.gstin)) {
    return { error: 'Your business GSTIN is missing or invalid. Add it in Settings first.' }
  }
  if (!stateNameFromCode(payload.place_of_supply_code)) return { error: 'Select the place of supply' }

  const registered = !!supplier.gstin
  const invoiceNo = text(payload.supplier_invoice_no, 50)
  if (registered && !invoiceNo) return { error: "Enter the supplier's invoice number" }

  const igst = isInterState(supplier.state_code, payload.place_of_supply_code)
  const cleanItems = items.map((it, idx) => ({
    sl_no: idx + 1,
    product_id: it.product_id || null,
    description: String(it.description || '').trim(),
    hsn_sac: String(it.hsn_sac || '').trim() || null,
    quantity: Number(it.quantity),
    unit: it.unit || 'NOS',
    rate: Number(it.rate),
    discount_percent: Number(it.discount_percent) || 0,
    // Only a registered supplier can charge GST
    gst_rate: registered ? Number(it.gst_rate) : 0,
  }))
  for (const i of cleanItems) {
    const where = `Item ${i.sl_no}${i.description ? ` (${i.description})` : ''}`
    if (!i.description) return { error: `${where} needs a description` }
    if (registered && !i.hsn_sac) return { error: `${where} needs an HSN/SAC` }
    if (i.hsn_sac && !/^[0-9]{4,8}$/.test(i.hsn_sac)) return { error: `${where}: HSN/SAC must be 4 to 8 digits` }
    if (!Number.isFinite(i.quantity) || i.quantity <= 0) return { error: `${where} needs a quantity above zero` }
    if (!Number.isFinite(i.rate) || i.rate < 0) return { error: `${where}: the rate can't be below zero` }
    if (i.discount_percent < 0 || i.discount_percent > 100) return { error: `${where}: the discount must be between 0 and 100%` }
    if (!isGstRate(i.gst_rate)) return { error: `${where}: select a valid GST rate` }
  }

  const totals = billTotals(cleanItems, igst, payload.printed_total)
  if (totals.error) return { error: totals.error }
  if (totals.total_amount <= 0) return { error: 'The bill total must be above zero. Enter the rates.' }

  const details = {}
  for (const [key] of BILL_DETAILS) {
    const v = text(payload.details?.[key])
    if (v) details[key] = v
  }

  return {
    header: {
      financial_year: financialYearOf(payload.entry_date),
      entry_date: payload.entry_date,
      supplier_invoice_no: invoiceNo,
      supplier_invoice_date: payload.supplier_invoice_date,
      supplier_invoice_fy: financialYearOf(payload.supplier_invoice_date),
      due_date: payload.due_date || null,
      creditor_id: supplier.id,
      supplier_name: supplier.name,
      supplier_firm_name: supplier.firm_name,
      supplier_gstin: supplier.gstin,
      supplier_details: {
        pan: supplier.pan, phone: supplier.phone,
        address_line1: supplier.address_line1, address_line2: supplier.address_line2,
        city: supplier.city, state: supplier.state, state_code: supplier.state_code, pincode: supplier.pincode,
      },
      place_of_supply_code: payload.place_of_supply_code,
      is_igst: igst,
      itc_eligible: totals.total_tax > 0 && payload.itc_eligible === true,
      details,
      taxable_value: totals.taxable_value,
      cgst_amount: totals.cgst_amount,
      sgst_amount: totals.sgst_amount,
      igst_amount: totals.igst_amount,
      round_off: totals.round_off,
      total_amount: totals.total_amount,
      notes: text(payload.notes, 1000),
    },
    items: cleanItems.map(i => ({ ...i, ...computeInvoiceLine(i, igst) })),
  }
}

function refresh(id) {
  revalidatePath('/dashboard/accounting/purchase')
  revalidatePath(`/dashboard/accounting/purchase/${id}`)
  revalidatePath('/dashboard/purchases')
  revalidatePath('/dashboard/creditors', 'layout')
}

// Bill, lines and purchase links are saved together in the database, which also
// gives a new bill its number (database/accounting_purchase_bills.sql).
async function saveBill(id, payload, purchaseIds) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const built = await buildBill(supabase, tenantId, payload)
  if (built.error) return { error: built.error }

  const { data, error } = await supabase.rpc('save_purchase_bill', {
    p_tenant_id: tenantId, p_id: id, p_header: built.header, p_items: built.items, p_purchases: purchaseIds,
  })
  if (error) return { error: error.message }
  refresh(data.id)
  return { success: true, id: data.id, entry_number: data.entry_number }
}

export async function createPurchaseBill(payload) {
  const denied = await guard('accounting.create')
  if (denied) return denied
  return saveBill(null, payload, Array.isArray(payload?.purchase_ids) ? payload.purchase_ids : [])
}

/** Change a bill. Its entry number, supplier and purchases stay. */
export async function updatePurchaseBill(id, payload) {
  const denied = await guard('accounting.edit')
  if (denied) return denied
  const current = await getPurchaseBill(id)
  if (!current) return { error: 'Bill not found' }
  return saveBill(id, { ...payload, creditor_id: current.creditor_id }, [])
}

/** Cancel a bill. It keeps its number; its purchases count in Creditors again. */
export async function cancelPurchaseBill(id, reason) {
  const denied = await guard('accounting.cancel')
  if (denied) return denied
  const why = text(reason)
  if (!why) return { error: 'Enter why this bill is cancelled' }
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const { error } = await supabase.rpc('cancel_purchase_bill', { p_tenant_id: tenantId, p_id: id, p_reason: why })
  if (error) return { error: error.message }
  refresh(id)
  return { success: true }
}
