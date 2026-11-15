'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { featureOffError } from '@/lib/feature-guard'
import { revalidatePath } from 'next/cache'
import { getUserRole } from './auth'

const PAGE_SIZE = 50

export async function getPurchasesPage({ page = 1, pageSize = PAGE_SIZE } = {}) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * pageSize
  const to = from + pageSize - 1

  const query = supabase
    .from('purchases')
    .select('*, creditor:creditors(id, name)', { count: 'estimated' })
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
    .select('*, creditor:creditors(id, name, phone)')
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

  return { ...purchase, items: items || [] }
}

export async function createPurchase(formData) {
  const featureOff = await featureOffError('purchases')
  if (featureOff) return { error: featureOff }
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

  for (const it of items) {
    if (!it.description || !String(it.description).trim()) return { error: 'Product description required for each row' }
    const q = parseFloat(it.quantity)
    const r = parseFloat(it.rate)
    if (!Number.isFinite(q) || q <= 0) return { error: 'Quantity must be greater than 0' }
    if (!Number.isFinite(r) || r < 0) return { error: 'Enter a valid rate' }
  }

  const cgst_percentage = parseFloat(formData.get('cgst_percentage')) || 0
  const sgst_percentage = parseFloat(formData.get('sgst_percentage')) || 0
  const transport_charges = parseFloat(formData.get('transport_charges')) || 0
  const tax_includes_charges = formData.get('tax_includes_charges') === 'true'
  const notes = formData.get('notes') || null

  const subtotal = items.reduce((s, it) => s + (parseFloat(it.quantity) * parseFloat(it.rate)), 0)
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
    }])
    .select('id')
    .single()

  if (pErr) return { error: pErr.message }

  const itemRows = items.map((it) => {
    const quantity = parseFloat(it.quantity)
    const rate = parseFloat(it.rate)
    return {
      tenant_id: tenantId,
      purchase_id: purchase.id,
      creditor_product_id: it.creditor_product_id || null,
      description: String(it.description).trim(),
      quantity,
      rate,
      amount: quantity * rate,
    }
  })

  const { error: iErr } = await supabase.from('purchase_items').insert(itemRows)
  if (iErr) {
    // Roll back purchase row if items failed
    await supabase.from('purchases').delete().eq('id', purchase.id).eq('tenant_id', tenantId)
    return { error: iErr.message }
  }

  revalidatePath('/dashboard/purchases')
  return { success: true, purchaseId: purchase.id }
}

export async function updatePurchase(id, formData) {
  const featureOff = await featureOffError('purchases')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const role = await getUserRole()
  if (role === 'viewer') return { error: 'Viewers cannot edit existing records' }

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

  for (const it of items) {
    if (!it.description || !String(it.description).trim()) return { error: 'Product description required for each row' }
    const q = parseFloat(it.quantity)
    const r = parseFloat(it.rate)
    if (!Number.isFinite(q) || q <= 0) return { error: 'Quantity must be greater than 0' }
    if (!Number.isFinite(r) || r < 0) return { error: 'Enter a valid rate' }
  }

  const cgst_percentage = parseFloat(formData.get('cgst_percentage')) || 0
  const sgst_percentage = parseFloat(formData.get('sgst_percentage')) || 0
  const transport_charges = parseFloat(formData.get('transport_charges')) || 0
  const tax_includes_charges = formData.get('tax_includes_charges') === 'true'
  const notes = formData.get('notes') || null

  const subtotal = items.reduce((s, it) => s + (parseFloat(it.quantity) * parseFloat(it.rate)), 0)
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

  const itemRows = items.map((it) => {
    const quantity = parseFloat(it.quantity)
    const rate = parseFloat(it.rate)
    return {
      tenant_id: tenantId,
      purchase_id: id,
      creditor_product_id: it.creditor_product_id || null,
      description: String(it.description).trim(),
      quantity,
      rate,
      amount: quantity * rate,
    }
  })

  const { error: iErr } = await supabase.from('purchase_items').insert(itemRows)
  if (iErr) return { error: iErr.message }

  revalidatePath('/dashboard/purchases')
  revalidatePath(`/dashboard/purchases/${id}`)
  return { success: true, purchaseId: id }
}

export async function deletePurchase(id) {
  const featureOff = await featureOffError('purchases')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const role = await getUserRole()
  if (role !== 'owner') return { error: 'Only owners can delete purchases' }

  const { error } = await supabase
    .from('purchases')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }
  revalidatePath('/dashboard/purchases')
  return { success: true }
}
