'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { normalizeRateUnit, parseWood, perPieceFactor } from '@/lib/units'
import { revalidatePath } from 'next/cache'
import { getUserRole } from './auth'

const PAGE_SIZE = 50

// Parse "8×4" / "7x2.5" style sizes (in feet) into square feet. Returns null when
// no measurement is present. Mirrors the challan form's area parser so a rate can
// be entered per-sqft and converted to a per-piece amount.
function parseAreaSqft(text) {
  if (!text) return null
  const m = String(text).match(/(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)/)
  if (!m) return null
  const a = parseFloat(m[1])
  const b = parseFloat(m[2])
  if (!a || !b) return null
  return a * b
}

// Discount is applied per unit. For 'amount' the value is rupees off each unit;
// for 'percentage' the value is a per-unit percent off the rate (same math as
// applying it to the line total since percentage is scale-invariant).
// The per-piece amount is scaled by the rate unit's factor derived from the
// description: sqft → area (8×4), rft → length (8ft), cft → W×T×L÷144
// (2×0.5 ... 8ft). Mirrors the form-side math exactly (perPieceFactor).
function computeItemAmount(quantity, rate, discountType, discountValue, rateUnit, description) {
  const q = parseFloat(quantity) || 0
  const r = parseFloat(rate) || 0
  const d = parseFloat(discountValue) || 0
  const effRate = discountType === 'percentage'
    ? Math.max(0, r * (1 - d / 100))
    : Math.max(0, r - d)
  const area = parseAreaSqft(description)
  const wood = parseWood(description)
  const perUnit = effRate * perPieceFactor({ rate_unit: rateUnit, area, wood })
  return q * perUnit
}

export async function getQuotationsPage({ page = 1, pageSize = PAGE_SIZE } = {}) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * pageSize
  const to = from + pageSize - 1

  const { data, count, error } = await supabase
    .from('quotations')
    .select('*', { count: 'estimated' })
    .eq('tenant_id', tenantId)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, to)

  if (error) {
    console.error('Error fetching quotations:', error)
    return { data: [], count: 0, page: safePage, pageSize }
  }
  return { data: data || [], count: count || 0, page: safePage, pageSize }
}

export async function getQuotation(id) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('quotations')
    .select('*, quotation_items(*), letterhead:tenant_letterheads(*)')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .single()

  if (error) {
    console.error('Error fetching quotation:', error)
    return null
  }
  // Sort items by creation order for stable display
  data.quotation_items = (data.quotation_items || []).slice().sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''))
  return data
}

export async function getNextQuotationNumber() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .rpc('next_quotation_number', { p_tenant_id: tenantId })

  if (error) {
    console.error('Error getting next quotation number:', error)
    return '001'
  }
  return data
}

export async function createQuotation(formData) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  try {
    const quotationNumber = await getNextQuotationNumber()

    const itemsJson = formData.get('items')
    const items = JSON.parse(itemsJson || '[]')
    if (!items.length) return { error: 'Add at least one item' }

    const cgstPercentage = parseFloat(formData.get('cgst_percentage')) || 0
    const sgstPercentage = parseFloat(formData.get('sgst_percentage')) || 0
    const transportCharges = parseFloat(formData.get('transport_charges')) || 0
    const labourCharges = parseFloat(formData.get('labour_charges')) || 0
    const taxIncludesCharges = formData.get('tax_includes_charges') === 'true'

    const itemRows = items.map((item) => {
      const rateUnit = normalizeRateUnit(item.rate_unit)
      const amount = computeItemAmount(item.quantity, item.rate, item.discount_type, item.discount_value, rateUnit, item.description)
      return {
        tenant_id: tenantId,
        description: item.description,
        quantity: parseFloat(item.quantity) || 0,
        rate: parseFloat(item.rate) || 0,
        rate_unit: rateUnit,
        discount_type: item.discount_type === 'percentage' ? 'percentage' : 'amount',
        discount_value: parseFloat(item.discount_value) || 0,
        amount,
        inventory_id: item.inventory_id || null,
      }
    })

    const subtotal = itemRows.reduce((s, it) => s + it.amount, 0)
    // Whole-bill discount comes off the subtotal before tax, so it lowers the GST
    // base too. Clamped so a discount larger than the bill can't go negative.
    const lumpsumDiscount = Math.min(
      Math.max(parseFloat(formData.get('lumpsum_discount')) || 0, 0),
      subtotal
    )
    const netSubtotal = subtotal - lumpsumDiscount
    const taxBase = taxIncludesCharges ? netSubtotal + transportCharges + labourCharges : netSubtotal
    const cgstAmount = (taxBase * cgstPercentage) / 100
    const sgstAmount = (taxBase * sgstPercentage) / 100
    // Round the grand total to the nearest rupee (subtotal/GST/charges stay exact);
    // the print derives the round-off adjustment from these stored components.
    const totalAmount = Math.round(netSubtotal + transportCharges + labourCharges + cgstAmount + sgstAmount)

    const { data: quotation, error: qErr } = await supabase
      .from('quotations')
      .insert([{
        tenant_id: tenantId,
        quotation_number: quotationNumber,
        customer_name: formData.get('customer_name'),
        customer_id: formData.get('customer_id') || null,
        site_id: formData.get('site_id') || null,
        site_address: formData.get('site_address') || null,
        phone: formData.get('phone') || null,
        additional_phone: formData.get('additional_phone') || null,
        date: formData.get('date'),
        subtotal,
        cgst_percentage: cgstPercentage,
        sgst_percentage: sgstPercentage,
        cgst_amount: cgstAmount,
        sgst_amount: sgstAmount,
        transport_charges: transportCharges,
        labour_charges: labourCharges,
        lumpsum_discount: lumpsumDiscount,
        total_amount: totalAmount,
        notes: formData.get('notes') || null,
        is_walkin: formData.get('is_walkin') === 'true',
        letterhead_id: formData.get('letterhead_id') || null,
        tax_includes_charges: taxIncludesCharges,
      }])
      .select()
      .single()

    if (qErr) return { error: qErr.message }

    const { error: iErr } = await supabase
      .from('quotation_items')
      .insert(itemRows.map(r => ({ ...r, quotation_id: quotation.id })))

    if (iErr) {
      await supabase.from('quotations').delete().eq('id', quotation.id).eq('tenant_id', tenantId)
      return { error: iErr.message }
    }

    revalidatePath('/dashboard/quotations')
    return { success: true, quotationId: quotation.id }
  } catch (error) {
    return { error: error.message }
  }
}

export async function updateQuotation(quotationId, formData) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const role = await getUserRole()
  if (role === 'viewer') return { error: 'Viewers cannot edit existing records' }

  try {
    const itemsJson = formData.get('items')
    const items = JSON.parse(itemsJson || '[]')
    if (!items.length) return { error: 'Add at least one item' }

    const cgstPercentage = parseFloat(formData.get('cgst_percentage')) || 0
    const sgstPercentage = parseFloat(formData.get('sgst_percentage')) || 0
    const transportCharges = parseFloat(formData.get('transport_charges')) || 0
    const labourCharges = parseFloat(formData.get('labour_charges')) || 0
    const taxIncludesCharges = formData.get('tax_includes_charges') === 'true'

    const itemRows = items.map((item) => {
      const rateUnit = normalizeRateUnit(item.rate_unit)
      const amount = computeItemAmount(item.quantity, item.rate, item.discount_type, item.discount_value, rateUnit, item.description)
      return {
        tenant_id: tenantId,
        quotation_id: quotationId,
        description: item.description,
        quantity: parseFloat(item.quantity) || 0,
        rate: parseFloat(item.rate) || 0,
        rate_unit: rateUnit,
        discount_type: item.discount_type === 'percentage' ? 'percentage' : 'amount',
        discount_value: parseFloat(item.discount_value) || 0,
        amount,
        inventory_id: item.inventory_id || null,
      }
    })

    const subtotal = itemRows.reduce((s, it) => s + it.amount, 0)
    // Whole-bill discount comes off the subtotal before tax, so it lowers the GST
    // base too. Clamped so a discount larger than the bill can't go negative.
    const lumpsumDiscount = Math.min(
      Math.max(parseFloat(formData.get('lumpsum_discount')) || 0, 0),
      subtotal
    )
    const netSubtotal = subtotal - lumpsumDiscount
    const taxBase = taxIncludesCharges ? netSubtotal + transportCharges + labourCharges : netSubtotal
    const cgstAmount = (taxBase * cgstPercentage) / 100
    const sgstAmount = (taxBase * sgstPercentage) / 100
    // Round the grand total to the nearest rupee (subtotal/GST/charges stay exact);
    // the print derives the round-off adjustment from these stored components.
    const totalAmount = Math.round(netSubtotal + transportCharges + labourCharges + cgstAmount + sgstAmount)

    const { error: uErr } = await supabase
      .from('quotations')
      .update({
        customer_name: formData.get('customer_name'),
        customer_id: formData.get('customer_id') || null,
        site_id: formData.get('site_id') || null,
        site_address: formData.get('site_address') || null,
        phone: formData.get('phone') || null,
        additional_phone: formData.get('additional_phone') || null,
        date: formData.get('date'),
        subtotal,
        cgst_percentage: cgstPercentage,
        sgst_percentage: sgstPercentage,
        cgst_amount: cgstAmount,
        sgst_amount: sgstAmount,
        transport_charges: transportCharges,
        labour_charges: labourCharges,
        lumpsum_discount: lumpsumDiscount,
        total_amount: totalAmount,
        notes: formData.get('notes') || null,
        is_walkin: formData.get('is_walkin') === 'true',
        letterhead_id: formData.get('letterhead_id') || null,
        tax_includes_charges: taxIncludesCharges,
        updated_at: new Date().toISOString(),
      })
      .eq('id', quotationId)
      .eq('tenant_id', tenantId)

    if (uErr) return { error: uErr.message }

    await supabase.from('quotation_items').delete().eq('quotation_id', quotationId).eq('tenant_id', tenantId)
    const { error: iErr } = await supabase.from('quotation_items').insert(itemRows)
    if (iErr) return { error: iErr.message }

    revalidatePath('/dashboard/quotations')
    revalidatePath(`/dashboard/quotations/${quotationId}`)
    return { success: true, quotationId }
  } catch (error) {
    return { error: error.message }
  }
}

export async function deleteQuotation(id) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const role = await getUserRole()
  if (role !== 'owner') return { error: 'Only owners can delete quotations' }

  const { error } = await supabase
    .from('quotations')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }
  revalidatePath('/dashboard/quotations')
  return { success: true }
}

// Convert quotation to challan/walk-in receipt. Items are copied with the
// post-discount effective rate so the challan's qty * rate math stays consistent.
// Inventory deduction happens here, since this is the point items become "delivered".
export async function convertQuotation(quotationId, { isWalkin = false } = {}) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const quotation = await getQuotation(quotationId)
  if (!quotation) return { error: 'Quotation not found' }

  // Next challan number from the existing sequence
  const { data: challanNumber, error: nErr } = await supabase
    .rpc('next_challan_number', { p_tenant_id: tenantId })
  if (nErr) return { error: nErr.message }

  // Build challan items — carry the original rate + discount across so the challan
  // shows the discount as-is (not a pre-discounted effective rate). amount stays post-discount.
  const challanItems = quotation.quotation_items.map((it) => ({
    tenant_id: tenantId,
    description: it.description,
    quantity: Number(it.quantity) || 0,
    rate: Number(it.rate) || 0,
    rate_unit: normalizeRateUnit(it.rate_unit),
    discount_type: it.discount_type === 'percentage' ? 'percentage' : 'amount',
    discount_value: Number(it.discount_value) || 0,
    amount: Number(it.amount) || 0,
    inventory_id: it.inventory_id || null,
  }))

  const { data: challan, error: cErr } = await supabase
    .from('challans')
    .insert([{
      tenant_id: tenantId,
      challan_number: challanNumber,
      customer_name: quotation.customer_name,
      customer_id: isWalkin ? null : (quotation.customer_id || null),
      site_id: isWalkin ? null : (quotation.site_id || null),
      site_address: quotation.site_address || null,
      phone: quotation.phone || null,
      additional_phone: quotation.additional_phone || null,
      date: new Date().toISOString().slice(0, 10),
      subtotal: quotation.subtotal,
      cgst_percentage: quotation.cgst_percentage,
      sgst_percentage: quotation.sgst_percentage,
      cgst_amount: quotation.cgst_amount,
      sgst_amount: quotation.sgst_amount,
      transport_charges: quotation.transport_charges,
      labour_charges: quotation.labour_charges,
      lumpsum_discount: quotation.lumpsum_discount || 0,
      total_amount: quotation.total_amount,
      notes: quotation.notes,
      is_walkin: !!isWalkin,
      tax_includes_charges: !!quotation.tax_includes_charges,
      // keep the same shop identity when a quotation becomes a challan
      letterhead_id: quotation.letterhead_id || null,
    }])
    .select()
    .single()

  if (cErr) return { error: cErr.message }

  const { error: iErr } = await supabase
    .from('challan_items')
    .insert(challanItems.map(it => ({ ...it, challan_id: challan.id })))

  if (iErr) {
    await supabase.from('challans').delete().eq('id', challan.id).eq('tenant_id', tenantId)
    return { error: iErr.message }
  }

  // Deduct inventory for any items tied to inventory rows
  const inventoryDeductions = challanItems.filter(i => i.inventory_id)
  if (inventoryDeductions.length > 0) {
    const invIds = [...new Set(inventoryDeductions.map(i => i.inventory_id))]
    const { data: invRows } = await supabase
      .from('inventory')
      .select('id, quantity')
      .in('id', invIds)

    const qtyById = new Map((invRows || []).map(r => [r.id, r.quantity]))
    const deductById = new Map()
    for (const i of inventoryDeductions) {
      deductById.set(i.inventory_id, (deductById.get(i.inventory_id) || 0) + i.quantity)
    }
    await Promise.all(
      [...deductById].map(([id, deduct]) => {
        const newQty = Math.max(0, (qtyById.get(id) || 0) - deduct)
        return supabase.from('inventory').update({ quantity: newQty }).eq('id', id)
      })
    )
  }

  // Mark quotation as converted
  await supabase
    .from('quotations')
    .update({ converted_to_challan_id: challan.id, updated_at: new Date().toISOString() })
    .eq('id', quotationId)
    .eq('tenant_id', tenantId)

  revalidatePath('/dashboard/quotations')
  revalidatePath(`/dashboard/quotations/${quotationId}`)
  revalidatePath('/dashboard/challans')
  return { success: true, challanId: challan.id }
}
