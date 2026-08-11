'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId, getTenant } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { getUserRole } from './auth'
import { hasModule } from './modules'
import { MODULES } from '@/lib/modules'
import {
  financialYearOf, isInterState, computeInvoiceLine, summariseInvoice, stateCodeFromGstin,
} from '@/lib/gst'

async function guard({ write = false } = {}) {
  if (!(await hasModule(MODULES.ACCOUNTING))) {
    return { error: 'The accounting module is not enabled for your business' }
  }
  if (write) {
    const role = await getUserRole()
    if (role === 'viewer') return { error: 'Viewers cannot create invoices' }
  }
  return null
}

const PAGE_SIZE = 50

export async function getSalesInvoices({ page = 1 } = {}) {
  if (await guard()) return { data: [], count: 0, page: 1, pageSize: PAGE_SIZE }

  const supabase = await createClient()
  const tenantId = await getTenantId()
  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * PAGE_SIZE

  const { data, count, error } = await supabase
    .from('sales_invoices')
    .select('id, invoice_number, invoice_date, buyer_name, buyer_firm_name, buyer_gstin, total_amount, is_igst', { count: 'estimated' })
    .eq('tenant_id', tenantId)
    .order('invoice_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, from + PAGE_SIZE - 1)

  if (error) {
    console.error('Error fetching sales invoices:', error)
    return { data: [], count: 0, page: safePage, pageSize: PAGE_SIZE }
  }
  return { data: data || [], count: count || 0, page: safePage, pageSize: PAGE_SIZE }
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
    .select('id, challan_number, date, total_amount, challan_items(id, description, quantity, rate, rate_unit, amount, discount_type, discount_value)')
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
    .not('source_challan_ids', 'is', null)

  const usedBy = new Map()
  for (const inv of invoices || []) {
    for (const cid of inv.source_challan_ids || []) {
      if (!usedBy.has(cid)) usedBy.set(cid, inv.invoice_number)
    }
  }

  return (challans || []).map(c => ({
    ...c,
    invoiced_on: usedBy.get(c.id) || null,
  }))
}

export async function createSalesInvoice(payload) {
  const denied = await guard({ write: true })
  if (denied) return denied

  const supabase = await createClient()
  const tenantId = await getTenantId()
  const tenant = await getTenant()
  if (!tenantId) return { error: 'No tenant selected' }

  const items = Array.isArray(payload?.items) ? payload.items : []
  if (items.length === 0) return { error: 'Add at least one item' }
  if (!payload?.customer_id) return { error: 'Select a customer' }
  if (!payload?.invoice_date) return { error: 'Invoice date is required' }

  // Buyer snapshot — an issued invoice must not change if the party is edited
  const { data: customer, error: custErr } = await supabase
    .from('customers')
    .select('*')
    .eq('id', payload.customer_id)
    .eq('tenant_id', tenantId)
    .single()
  if (custErr || !customer) return { error: 'Customer not found' }
  if (!customer.is_accounting) return { error: 'This customer is not enabled for accounting' }

  // Seller state: from the tenant's own GSTIN
  const sellerStateCode = stateCodeFromGstin(tenant?.gstin)
  if (!sellerStateCode) {
    return { error: "Your business GSTIN is missing or invalid — set it in Settings before raising invoices" }
  }

  const placeOfSupply = payload.place_of_supply_code || customer.state_code
  if (!placeOfSupply) return { error: 'Place of supply is required' }
  const igst = isInterState(sellerStateCode, placeOfSupply)

  // Server-side recomputation — never trust client totals
  const computedItems = items.map((it, idx) => {
    const line = computeInvoiceLine(it, igst)
    return {
      tenant_id: tenantId,
      sl_no: idx + 1,
      product_id: it.product_id || null,
      description: String(it.description || '').trim(),
      hsn_sac: String(it.hsn_sac || '').trim(),
      quantity: parseFloat(it.quantity) || 0,
      unit: it.unit || 'NOS',
      rate: parseFloat(it.rate) || 0,
      discount_percent: parseFloat(it.discount_percent) || 0,
      gst_rate: parseFloat(it.gst_rate) || 0,
      ...line,
    }
  })

  const bad = computedItems.find(i => !i.description || !i.hsn_sac || i.quantity <= 0)
  if (bad) return { error: 'Every item needs a description, HSN/SAC and a quantity above zero' }

  const totals = summariseInvoice(items, igst)
  const fy = financialYearOf(payload.invoice_date)

  const { data: invoiceNumber, error: numErr } = await supabase
    .rpc('next_sales_invoice_number', { p_tenant_id: tenantId, p_fy: fy })
  if (numErr) return { error: numErr.message }

  const { data: invoice, error: invErr } = await supabase
    .from('sales_invoices')
    .insert([{
      tenant_id: tenantId,
      invoice_number: invoiceNumber,
      financial_year: fy,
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
      delivery_note: payload.delivery_note || null,
      payment_terms: payload.payment_terms || null,
      supplier_ref: payload.supplier_ref || null,
      other_references: payload.other_references || null,
      buyer_order_no: payload.buyer_order_no || null,
      buyer_order_date: payload.buyer_order_date || null,
      despatch_doc_no: payload.despatch_doc_no || null,
      delivery_note_date: payload.delivery_note_date || null,
      despatched_through: payload.despatched_through || null,
      destination: payload.destination || null,
      terms_of_delivery: payload.terms_of_delivery || null,
      eway_bill_no: payload.eway_bill_no || null,
      transporter_name: payload.transporter_name || null,
      vehicle_no: payload.vehicle_no || null,
      taxable_value: totals.taxable_value,
      cgst_amount: totals.cgst_amount,
      sgst_amount: totals.sgst_amount,
      igst_amount: totals.igst_amount,
      round_off: totals.round_off,
      total_amount: totals.total_amount,
      notes: payload.notes || null,
      source_challan_ids: Array.isArray(payload.source_challan_ids) && payload.source_challan_ids.length
        ? payload.source_challan_ids
        : null,
    }])
    .select()
    .single()

  if (invErr) return { error: invErr.message }

  const { error: itemsErr } = await supabase
    .from('sales_invoice_items')
    .insert(computedItems.map(i => ({ ...i, invoice_id: invoice.id })))

  if (itemsErr) {
    // Don't leave a headless invoice behind
    await supabase.from('sales_invoices').delete().eq('id', invoice.id).eq('tenant_id', tenantId)
    return { error: itemsErr.message }
  }

  revalidatePath('/dashboard/accounting/sales')
  return { success: true, id: invoice.id, invoice_number: invoiceNumber }
}

export async function deleteSalesInvoice(id) {
  const denied = await guard({ write: true })
  if (denied) return denied

  const role = await getUserRole()
  if (role !== 'owner') return { error: 'Only owners can delete invoices' }

  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { error } = await supabase
    .from('sales_invoices')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/accounting/sales')
  return { success: true }
}
