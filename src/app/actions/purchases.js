'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { featureOffError } from '@/lib/feature-guard'
import { revalidatePath } from 'next/cache'
import { permissionError } from '@/lib/permission-guard'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import { loadStockOptions } from '@/lib/stock-options'
import { lockedPurchaseError } from '@/lib/purchase-bill'
import { loadPurchaseReturns, returnedPurchaseError } from '@/lib/purchase-returns'

const PAGE_SIZE = 50

// Wholesale (Purchase orders feature): bill lines can be linked to a stock item
// (inventory_id) — a database trigger adds the quantity to stock, and takes it
// back out when the line is deleted (edits delete + re-insert, so they stay
// right) — and to a PO line (po_item_id), whose received quantity follows.
// Rates may be left blank ("rates later"); the bill is marked rates_pending.
async function stockBillsOn() {
  const tenant = await getTenant()
  return isFeatureEnabled(tenant, 'purchase_orders') && isFeatureEnabled(tenant, 'inventory')
}

// A purchase on a GST bill counts in accounting, and a return is valued from its
// purchase: neither may change under them
async function purchaseLock(supabase, tenantId, id) {
  const { data, error } = await supabase
    .from('purchases')
    .select('purchase_bill:purchase_bills(entry_number)')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .maybeSingle()
  if (error) return error.message
  if (data?.purchase_bill) return lockedPurchaseError(data.purchase_bill)
  const returns = await loadPurchaseReturns(supabase, tenantId, { purchaseIds: [id] })
  if (returns.error) return returns.error
  return returns.data.length ? returnedPurchaseError(returns.data) : null
}

const blank = (v) => v === '' || v === null || v === undefined

/**
 * Validate posted lines into insertable rows (without purchase_id).
 * Returns { rows, ratesPending, poId } or { error }.
 */
async function prepareItems(supabase, tenantId, items, creditorId) {
  const stockOn = await stockBillsOn()
  let ratesPending = false

  const invIds = [...new Set(items.map(it => it.inventory_id).filter(Boolean))]
  const poItemIds = [...new Set(items.map(it => it.po_item_id).filter(Boolean))]
  const okInv = new Set()
  const poOf = new Map()
  if (invIds.length) {
    const { data, error } = await supabase.from('inventory').select('id').eq('tenant_id', tenantId).in('id', invIds)
    if (error) return { error: error.message }
    for (const r of data || []) okInv.add(r.id)
    if (okInv.size !== invIds.length) return { error: 'A stock item on this bill no longer exists' }
  }
  if (poItemIds.length) {
    const { data, error } = await supabase
      .from('purchase_order_items')
      .select('id, po:purchase_orders!inner(id, creditor_id, status)')
      .eq('tenant_id', tenantId)
      .in('id', poItemIds)
    if (error) return { error: error.message }
    for (const r of data || []) {
      if (r.po.creditor_id !== creditorId) return { error: 'These PO items belong to a different supplier' }
      if (r.po.status === 'draft' || r.po.status === 'cancelled') return { error: 'Goods can only be received on a sent PO' }
      poOf.set(r.id, r.po.id)
    }
    if (poOf.size !== poItemIds.length) return { error: 'A PO line on this bill no longer exists' }
  }

  const rows = []
  for (const it of items) {
    if (!it.description || !String(it.description).trim()) return { error: 'Product description required for each row' }
    const quantity = parseFloat(it.quantity)
    if (!Number.isFinite(quantity) || quantity <= 0) return { error: 'Quantity must be greater than 0' }
    // Stock is counted in whole pieces; decimals only on lines that don't add to stock
    if (it.inventory_id && !Number.isInteger(quantity)) return { error: `Quantity must be a whole number for ${String(it.description).trim()}` }
    // Links are kept even if the feature is later switched off, so editing an
    // old bill never loses (and so un-counts) its stock
    const linked = !!it.inventory_id
    let rate = parseFloat(it.rate)
    if (blank(it.rate) && (stockOn || linked)) {
      rate = 0
      ratesPending = true
    } else if (!Number.isFinite(rate) || rate < 0) {
      return { error: 'Enter a valid rate' }
    }
    rows.push({
      tenant_id: tenantId,
      creditor_product_id: it.creditor_product_id || null,
      inventory_id: linked ? it.inventory_id : null,
      po_item_id: it.po_item_id || null,
      description: String(it.description).trim(),
      quantity,
      rate,
      amount: quantity * rate,
    })
  }
  const poId = poItemIds.length ? poOf.get(poItemIds[0]) : null
  return { rows, ratesPending, poId }
}

/** Stock items for the purchase form's "Add from stock" (wholesale only). */
export async function getPurchaseStockOptions() {
  if (!(await stockBillsOn())) return []
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return []
  return loadStockOptions(supabase, tenantId)
}

export async function getPurchasesPage({ page = 1, pageSize = PAGE_SIZE } = {}) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * pageSize
  const to = from + pageSize - 1

  const query = supabase
    .from('purchases')
    .select('*, creditor:creditors(id, name), purchase_bill:purchase_bills(id, entry_number)', { count: 'estimated' })
    .eq('tenant_id', tenantId)

  const { data, count, error } = await query.order('date', { ascending: false }).order('created_at', { ascending: false }).range(from, to)
  if (error) {
    console.error('Error fetching purchases page:', error)
    return { data: [], count: 0, page: safePage, pageSize }
  }
  return { data: data || [], count: count || 0, page: safePage, pageSize }
}

export async function getPurchase(id) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data: purchase, error } = await supabase
    .from('purchases')
    .select('*, creditor:creditors(id, name, phone), purchase_bill:purchase_bills(id, entry_number)')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .single()
  if (error) {
    console.error('Error fetching purchase:', error)
    return null
  }

  const { data: items } = await supabase
    .from('purchase_items')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('purchase_id', id)
    .order('created_at')

  const returns = await loadPurchaseReturns(supabase, tenantId, { purchaseIds: [id] })
  if (returns.error) throw new Error(returns.error)

  return { ...purchase, items: items || [], returns: returns.data }
}

export async function createPurchase(formData) {
  const featureOff = await featureOffError('purchases')
  if (featureOff) return { error: featureOff }
  const denied = await permissionError('purchases.create')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const creditor_id = formData.get('creditor_id')
  if (!creditor_id) return { error: 'Select a creditor' }

  const date = formData.get('date')
  if (!date) return { error: 'Date is required' }

  let items = []
  try {
    items = JSON.parse(formData.get('items') || '[]')
  } catch {
    return { error: 'Invalid items payload' }
  }
  if (!items.length) return { error: 'Add at least one product' }

  const prepared = await prepareItems(supabase, tenantId, items, creditor_id)
  if (prepared.error) return { error: prepared.error }

  const cgst_percentage = parseFloat(formData.get('cgst_percentage')) || 0
  const sgst_percentage = parseFloat(formData.get('sgst_percentage')) || 0
  const transport_charges = parseFloat(formData.get('transport_charges')) || 0
  const tax_includes_charges = formData.get('tax_includes_charges') === 'true'
  const notes = formData.get('notes') || null

  const subtotal = prepared.rows.reduce((s, r) => s + r.amount, 0)
  const tax_base = tax_includes_charges ? subtotal + transport_charges : subtotal
  const cgst_amount = (tax_base * cgst_percentage) / 100
  const sgst_amount = (tax_base * sgst_percentage) / 100
  const total_amount = subtotal + transport_charges + cgst_amount + sgst_amount

  const purchase_number = (formData.get('purchase_number') || '').trim() || null

  const { data: purchase, error: pErr } = await supabase
    .from('purchases')
    .insert([{
      tenant_id: tenantId,
      purchase_number,
      creditor_id,
      date,
      subtotal,
      cgst_percentage,
      sgst_percentage,
      cgst_amount,
      sgst_amount,
      transport_charges,
      total_amount,
      notes,
      tax_includes_charges,
      rates_pending: prepared.ratesPending,
      po_id: prepared.poId,
    }])
    .select('id')
    .single()

  if (pErr) return { error: pErr.message }

  const itemRows = prepared.rows.map(r => ({ ...r, purchase_id: purchase.id }))

  const { error: iErr } = await supabase.from('purchase_items').insert(itemRows)
  if (iErr) {
    // Roll back purchase row if items failed
    await supabase.from('purchases').delete().eq('id', purchase.id).eq('tenant_id', tenantId)
    return { error: iErr.message }
  }

  revalidatePath('/dashboard/purchases')
  if (prepared.poId) revalidatePath('/dashboard', 'layout')
  return { success: true, purchaseId: purchase.id, poId: prepared.poId }
}

export async function updatePurchase(id, formData) {
  const featureOff = await featureOffError('purchases')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const denied = await permissionError('purchases.edit')
  if (denied) return { error: denied }
  const locked = await purchaseLock(supabase, tenantId, id)
  if (locked) return { error: locked }

  const creditor_id = formData.get('creditor_id')
  if (!creditor_id) return { error: 'Select a creditor' }

  const date = formData.get('date')
  if (!date) return { error: 'Date is required' }

  let items = []
  try {
    items = JSON.parse(formData.get('items') || '[]')
  } catch {
    return { error: 'Invalid items payload' }
  }
  if (!items.length) return { error: 'Add at least one product' }

  const prepared = await prepareItems(supabase, tenantId, items, creditor_id)
  if (prepared.error) return { error: prepared.error }

  const cgst_percentage = parseFloat(formData.get('cgst_percentage')) || 0
  const sgst_percentage = parseFloat(formData.get('sgst_percentage')) || 0
  const transport_charges = parseFloat(formData.get('transport_charges')) || 0
  const tax_includes_charges = formData.get('tax_includes_charges') === 'true'
  const notes = formData.get('notes') || null

  const subtotal = prepared.rows.reduce((s, r) => s + r.amount, 0)
  const tax_base = tax_includes_charges ? subtotal + transport_charges : subtotal
  const cgst_amount = (tax_base * cgst_percentage) / 100
  const sgst_amount = (tax_base * sgst_percentage) / 100
  const total_amount = subtotal + transport_charges + cgst_amount + sgst_amount

  const purchase_number = (formData.get('purchase_number') || '').trim() || null

  const { error: uErr } = await supabase
    .from('purchases')
    .update({
      purchase_number,
      creditor_id,
      date,
      subtotal,
      cgst_percentage,
      sgst_percentage,
      cgst_amount,
      sgst_amount,
      transport_charges,
      total_amount,
      notes,
      tax_includes_charges,
      rates_pending: prepared.ratesPending,
      po_id: prepared.poId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (uErr) return { error: uErr.message }

  const { error: dErr } = await supabase
    .from('purchase_items')
    .delete()
    .eq('purchase_id', id)
    .eq('tenant_id', tenantId)

  if (dErr) return { error: dErr.message }

  const itemRows = prepared.rows.map(r => ({ ...r, purchase_id: id }))

  const { error: iErr } = await supabase.from('purchase_items').insert(itemRows)
  if (iErr) return { error: iErr.message }

  revalidatePath('/dashboard/purchases')
  revalidatePath(`/dashboard/purchases/${id}`)
  if (prepared.poId) revalidatePath('/dashboard', 'layout')
  return { success: true, purchaseId: id, poId: prepared.poId }
}

export async function deletePurchase(id) {
  const featureOff = await featureOffError('purchases')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const denied = await permissionError('purchases.delete')
  if (denied) return { error: denied }
  const locked = await purchaseLock(supabase, tenantId, id)
  if (locked) return { error: locked }

  const { error } = await supabase
    .from('purchases')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }
  revalidatePath('/dashboard', 'layout')
  return { success: true }
}
