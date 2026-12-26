'use server'

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { randomUUID } from 'crypto'
import { getTenant, getTenantId } from '@/lib/tenant'
import { isPendingItemsEnabled, deliveredQty } from '@/lib/pending-items'
import { featureOffError, walkinOffError } from '@/lib/feature-guard'
import { learnItemNames } from '@/lib/item-names'
import { realItemName } from '@/lib/item-name-key'
import { salespersonFieldsFromForm, resolveSalespersonIds } from '@/lib/salespersons'
import { normalizeRateUnit, parseArea, parseWood, perPieceFactor } from '@/lib/units'
import { revalidatePath } from 'next/cache'
import { permissionError } from '@/lib/permission-guard'
import { isWalkinSavingEnabled, resolveWalkinCustomer, recordWalkinPayment } from '@/lib/walkin-customers'

const PAGE_SIZE = 50

// Discount is applied per unit. For 'amount' the value is rupees off each unit;
// for 'percentage' the value is a per-unit percent off the rate (same math as
// applying it to the line total since percentage is scale-invariant).
// The per-piece amount is scaled by the rate unit's factor derived from the
// description: sqft → area (8×4), rft → length (8ft), cft → W×T×L÷144
// (2×0.5 ... 8ft). Mirrors the form-side math exactly (perPieceFactor).
// Stock lines size from their inventory row first (the line may be billed under
// another name with no size in it — Item names feature), like the form does.
function computeItemAmount(quantity, rate, discountType, discountValue, rateUnit, description, inv = null) {
  const q = parseFloat(quantity) || 0
  const r = parseFloat(rate) || 0
  const d = parseFloat(discountValue) || 0
  const effRate = discountType === 'percentage'
    ? Math.max(0, r * (1 - d / 100))
    : Math.max(0, r - d)
  const area = parseArea(inv?.measurement) || parseArea(description)
  const wood = parseWood(description) || (inv ? parseWood(realItemName(inv)) : null)
  const perUnit = effRate * perPieceFactor({ rate_unit: rateUnit, area, wood })
  return q * perUnit
}

// Inventory rows (with company name) for the stock lines of a quotation
async function inventoryForItems(supabase, tenantId, items) {
  const ids = [...new Set(items.map(i => i.inventory_id).filter(Boolean))]
  if (ids.length === 0) return new Map()
  const { data } = await supabase
    .from('inventory')
    .select('id, product_type, grade, measurement, thickness, company:companies(name, show_name_on_items)')
    .eq('tenant_id', tenantId)
    .in('id', ids)
  return new Map((data || []).map(i => [i.id, i]))
}

// ---- Per-line photos -------------------------------------------------------
// Stored in the laminate-photos bucket. A line's photo is either a site
// laminate photo (shared reference, never deleted here) or one taken on the
// quotation, which lives under {tenant}/quotations/{quotation}/ and is
// removed with the quotation.
const PHOTO_BUCKET = 'laminate-photos'
function quotationPhotoFolder(tenantId, quotationId) {
  return `${tenantId}/quotations/${quotationId}`
}
function isQuotationOwnedPhoto(tenantId, quotationId, path) {
  return typeof path === 'string' && path.startsWith(quotationPhotoFolder(tenantId, quotationId) + '/')
}
function photoFileAt(formData, index) {
  const f = formData.get(`photo_${index}`)
  return f && typeof f === 'object' && f.size > 0 ? f : null
}
async function removeStoragePaths(paths) {
  const valid = (paths || []).filter(Boolean)
  if (valid.length === 0) return
  const service = createServiceClient()
  const { error } = await service.storage.from(PHOTO_BUCKET).remove(valid)
  if (error) console.error('Error removing quotation photos:', error)
}
async function removeQuotationPhotoFolder(tenantId, quotationId) {
  const service = createServiceClient()
  const folder = quotationPhotoFolder(tenantId, quotationId)
  const { data: files } = await service.storage.from(PHOTO_BUCKET).list(folder, { limit: 1000 })
  if (files && files.length > 0) {
    await removeStoragePaths(files.map(f => `${folder}/${f.name}`))
  }
}
// Upload the photo files attached to items (photo_<index>) and return
// { byIndex: Map(index → path) }. All-or-nothing.
async function uploadItemPhotos(tenantId, quotationId, formData, count) {
  const service = createServiceClient()
  const uploaded = []
  const byIndex = new Map()
  for (let i = 0; i < count; i++) {
    const file = photoFileAt(formData, i)
    if (!file) continue
    const path = `${quotationPhotoFolder(tenantId, quotationId)}/${randomUUID()}.jpg`
    const { error } = await service.storage
      .from(PHOTO_BUCKET)
      .upload(path, file, { contentType: file.type || 'image/jpeg' })
    if (error) {
      await removeStoragePaths(uploaded)
      return { error: error.message }
    }
    uploaded.push(path)
    byIndex.set(i, path)
  }
  return { byIndex }
}

export async function getQuotationsPage({ page = 1, pageSize = PAGE_SIZE, search = '' } = {}) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * pageSize
  const to = from + pageSize - 1

  let query = supabase
    .from('quotations')
    .select('*', { count: 'estimated' })
    .eq('tenant_id', tenantId)

  if (search) {
    // Strip PostgREST OR/ilike meta chars to keep the query safe
    const cleaned = search.replace(/[%_,()]/g, '').trim()
    if (cleaned) {
      query = query.or(
        `quotation_number.ilike.%${cleaned}%,customer_name.ilike.%${cleaned}%,phone.ilike.%${cleaned}%`
      )
    }
  }

  const { data, count, error } = await query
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
    .select('*, quotation_items(*), letterhead:tenant_letterheads(*), customer_info:customers(gstin)')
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
  const featureOff = await featureOffError('quotations')
  if (featureOff) return { error: featureOff }
  const denied = await permissionError('quotations.create')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  if (formData.get('is_walkin') === 'true') {
    const walkinOff = await walkinOffError()
    if (walkinOff) return { error: walkinOff }
  }

  try {
    const quotationNumber = await getNextQuotationNumber()

    const itemsJson = formData.get('items')
    const items = JSON.parse(itemsJson || '[]')
    if (!items.length) return { error: 'Add at least one item' }
    // Stock items are counted in whole pieces (a converted challan takes them from stock)
    const fractional = items.find(it => it.inventory_id && !Number.isInteger(parseFloat(it.quantity) || 0))
    if (fractional) return { error: `Quantity must be a whole number for ${fractional.description || 'a stock item'}` }

    // IGST (inter-state) replaces CGST + SGST — never both on one bill

    const igstPercentage = Math.max(parseFloat(formData.get('igst_percentage')) || 0, 0)

    const cgstPercentage = igstPercentage > 0 ? 0 : (parseFloat(formData.get('cgst_percentage')) || 0)

    const sgstPercentage = igstPercentage > 0 ? 0 : (parseFloat(formData.get('sgst_percentage')) || 0)
    const transportCharges = parseFloat(formData.get('transport_charges')) || 0
    const labourCharges = parseFloat(formData.get('labour_charges')) || 0
    const taxIncludesCharges = formData.get('tax_includes_charges') === 'true'
    const showDiscountedRate = formData.get('show_discounted_rate') === 'true'
    const includePhotos = formData.get('include_photos') === 'true'

    const invById = await inventoryForItems(supabase, tenantId, items)
    const itemRows = items.map((item) => {
      const rateUnit = normalizeRateUnit(item.rate_unit)
      const amount = computeItemAmount(item.quantity, item.rate, item.discount_type, item.discount_value, rateUnit, item.description, invById.get(item.inventory_id))
      return {
        tenant_id: tenantId,
        photo_path: includePhotos && item.photo_path ? item.photo_path : null,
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
    const taxBase = taxIncludesCharges ? subtotal + transportCharges + labourCharges : subtotal
    const cgstAmount = (taxBase * cgstPercentage) / 100
    const sgstAmount = (taxBase * sgstPercentage) / 100
    const igstAmount = (taxBase * igstPercentage) / 100
    // Whole-bill discount is the LAST line on the bill, so it comes off the grand
    // total after charges and tax — it does not change the GST base.
    const grossTotal = subtotal + transportCharges + labourCharges + cgstAmount + sgstAmount + igstAmount
    const lumpsumDiscount = Math.min(
      Math.max(parseFloat(formData.get('lumpsum_discount')) || 0, 0),
      grossTotal
    )
    // Round the grand total to the nearest rupee (subtotal/GST/charges stay exact);
    // the print derives the round-off adjustment from these stored components.
    const totalAmount = Math.round(grossTotal - lumpsumDiscount)

    // Salesperson ids when the feature is on (quotations have no text column)
    const salespersonFields = await salespersonFieldsFromForm(supabase, tenantId, formData, { hasTextColumn: false })

    const { data: quotation, error: qErr } = await supabase
      .from('quotations')
      .insert([{
        ...salespersonFields,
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
        igst_percentage: igstPercentage,
        igst_amount: igstAmount,
        transport_charges: transportCharges,
        labour_charges: labourCharges,
        lumpsum_discount: lumpsumDiscount,
        total_amount: totalAmount,
        notes: formData.get('notes') || null,
        is_walkin: formData.get('is_walkin') === 'true',
        letterhead_id: formData.get('letterhead_id') || null,
        tax_includes_charges: taxIncludesCharges,
        show_discounted_rate: showDiscountedRate,
        include_photos: includePhotos,
      }])
      .select()
      .single()

    if (qErr) return { error: qErr.message }

    if (includePhotos) {
      const up = await uploadItemPhotos(tenantId, quotation.id, formData, itemRows.length)
      if (up.error) {
        await supabase.from('quotations').delete().eq('id', quotation.id).eq('tenant_id', tenantId)
        return { error: 'Photo upload failed: ' + up.error }
      }
      for (const [i, path] of up.byIndex) itemRows[i].photo_path = path
    }

    const { error: iErr } = await supabase
      .from('quotation_items')
      .insert(itemRows.map(r => ({ ...r, quotation_id: quotation.id })))

    if (iErr) {
      await removeQuotationPhotoFolder(tenantId, quotation.id)
      await supabase.from('quotations').delete().eq('id', quotation.id).eq('tenant_id', tenantId)
      return { error: iErr.message }
    }

    // Names typed on stock lines become suggestions next time (Item names feature)
    await learnItemNames(supabase, tenantId, itemRows)

    revalidatePath('/dashboard/quotations')
    return { success: true, quotationId: quotation.id }
  } catch (error) {
    return { error: error.message }
  }
}

export async function updateQuotation(quotationId, formData) {
  const featureOff = await featureOffError('quotations')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const denied = await permissionError('quotations.edit')
  if (denied) return { error: denied }

  // An existing walk-in quotation can stay one; a customer quotation can't become one
  if (formData.get('is_walkin') === 'true') {
    const walkinOff = await walkinOffError()
    if (walkinOff) {
      const { data: existing } = await supabase
        .from('quotations').select('is_walkin').eq('id', quotationId).eq('tenant_id', tenantId).single()
      if (!existing?.is_walkin) return { error: walkinOff }
    }
  }

  try {
    const itemsJson = formData.get('items')
    const items = JSON.parse(itemsJson || '[]')
    if (!items.length) return { error: 'Add at least one item' }
    // Stock items are counted in whole pieces (a converted challan takes them from stock)
    const fractional = items.find(it => it.inventory_id && !Number.isInteger(parseFloat(it.quantity) || 0))
    if (fractional) return { error: `Quantity must be a whole number for ${fractional.description || 'a stock item'}` }

    // IGST (inter-state) replaces CGST + SGST — never both on one bill

    const igstPercentage = Math.max(parseFloat(formData.get('igst_percentage')) || 0, 0)

    const cgstPercentage = igstPercentage > 0 ? 0 : (parseFloat(formData.get('cgst_percentage')) || 0)

    const sgstPercentage = igstPercentage > 0 ? 0 : (parseFloat(formData.get('sgst_percentage')) || 0)
    const transportCharges = parseFloat(formData.get('transport_charges')) || 0
    const labourCharges = parseFloat(formData.get('labour_charges')) || 0
    const taxIncludesCharges = formData.get('tax_includes_charges') === 'true'
    const showDiscountedRate = formData.get('show_discounted_rate') === 'true'
    const includePhotos = formData.get('include_photos') === 'true'

    const invById = await inventoryForItems(supabase, tenantId, items)
    const itemRows = items.map((item) => {
      const rateUnit = normalizeRateUnit(item.rate_unit)
      const amount = computeItemAmount(item.quantity, item.rate, item.discount_type, item.discount_value, rateUnit, item.description, invById.get(item.inventory_id))
      return {
        tenant_id: tenantId,
        quotation_id: quotationId,
        photo_path: includePhotos && item.photo_path ? item.photo_path : null,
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
    const taxBase = taxIncludesCharges ? subtotal + transportCharges + labourCharges : subtotal
    const cgstAmount = (taxBase * cgstPercentage) / 100
    const sgstAmount = (taxBase * sgstPercentage) / 100
    const igstAmount = (taxBase * igstPercentage) / 100
    // Whole-bill discount is the LAST line on the bill, so it comes off the grand
    // total after charges and tax — it does not change the GST base.
    const grossTotal = subtotal + transportCharges + labourCharges + cgstAmount + sgstAmount + igstAmount
    const lumpsumDiscount = Math.min(
      Math.max(parseFloat(formData.get('lumpsum_discount')) || 0, 0),
      grossTotal
    )
    // Round the grand total to the nearest rupee (subtotal/GST/charges stay exact);
    // the print derives the round-off adjustment from these stored components.
    const totalAmount = Math.round(grossTotal - lumpsumDiscount)

    // Salesperson ids when the feature is on (quotations have no text column)
    const salespersonFields = await salespersonFieldsFromForm(supabase, tenantId, formData, { hasTextColumn: false })

    const { error: uErr } = await supabase
      .from('quotations')
      .update({
        ...salespersonFields,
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
        igst_percentage: igstPercentage,
        igst_amount: igstAmount,
        transport_charges: transportCharges,
        labour_charges: labourCharges,
        lumpsum_discount: lumpsumDiscount,
        total_amount: totalAmount,
        notes: formData.get('notes') || null,
        is_walkin: formData.get('is_walkin') === 'true',
        letterhead_id: formData.get('letterhead_id') || null,
        tax_includes_charges: taxIncludesCharges,
        show_discounted_rate: showDiscountedRate,
        include_photos: includePhotos,
        updated_at: new Date().toISOString(),
      })
      .eq('id', quotationId)
      .eq('tenant_id', tenantId)

    if (uErr) return { error: uErr.message }

    // Photos this quotation itself owns before the edit, to drop the ones no longer used
    const { data: oldItems } = await supabase
      .from('quotation_items')
      .select('photo_path')
      .eq('quotation_id', quotationId)
      .eq('tenant_id', tenantId)
    const oldOwned = (oldItems || [])
      .map(r => r.photo_path)
      .filter(p => isQuotationOwnedPhoto(tenantId, quotationId, p))

    if (includePhotos) {
      const up = await uploadItemPhotos(tenantId, quotationId, formData, itemRows.length)
      if (up.error) return { error: 'Photo upload failed: ' + up.error }
      for (const [i, path] of up.byIndex) itemRows[i].photo_path = path
    }

    await supabase.from('quotation_items').delete().eq('quotation_id', quotationId).eq('tenant_id', tenantId)
    const { error: iErr } = await supabase.from('quotation_items').insert(itemRows)
    if (iErr) return { error: iErr.message }
    await learnItemNames(supabase, tenantId, itemRows)

    const stillUsed = new Set(itemRows.map(r => r.photo_path).filter(Boolean))
    await removeStoragePaths(oldOwned.filter(p => !stillUsed.has(p)))

    revalidatePath('/dashboard/quotations')
    revalidatePath(`/dashboard/quotations/${quotationId}`)
    return { success: true, quotationId }
  } catch (error) {
    return { error: error.message }
  }
}

export async function deleteQuotation(id) {
  const featureOff = await featureOffError('quotations')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const denied = await permissionError('quotations.delete')
  if (denied) return { error: denied }

  const { error } = await supabase
    .from('quotations')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }
  // Photos taken on this quotation go with it; site laminate photos are untouched
  await removeQuotationPhotoFolder(tenantId, id)
  revalidatePath('/dashboard/quotations')
  return { success: true }
}

// Convert quotation to challan/walk-in receipt. Items are copied with the
// post-discount effective rate so the challan's qty * rate math stays consistent.
// Inventory deduction happens here, since this is the point items become "delivered".
export async function convertQuotation(quotationId, { isWalkin = false } = {}) {
  const featureOff = await featureOffError('quotations') || await featureOffError('challans')
  if (featureOff) return { error: featureOff }
  // Converting makes a challan
  const denied = (await permissionError('quotations.view')) || (await permissionError('challans.create'))
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const quotation = await getQuotation(quotationId)
  if (!quotation) return { error: 'Quotation not found' }
  if (isWalkin) {
    const walkinOff = await walkinOffError()
    if (walkinOff) return { error: walkinOff }
  }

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
    pending_quantity: 0,
  }))

  // Walk-in receipt: no customer, unless the tenant saves walk-in customers —
  // then link the quotation's own customer, or save a new one.
  let walkinCustomerId = null
  if (isWalkin && await isWalkinSavingEnabled(supabase, tenantId)) {
    try {
      walkinCustomerId = await resolveWalkinCustomer(supabase, tenantId, {
        selectedId: quotation.customer_id || null,
        name: quotation.customer_name,
        phone: quotation.phone,
        address: quotation.site_address,
      })
    } catch (err) {
      return { error: err.message }
    }
  }

  // Carry the quotation's salesperson(s) over to the challan
  let salespersonFields = {}
  if (quotation.salesperson_ids?.length) {
    try {
      const { ids, text } = await resolveSalespersonIds(supabase, tenantId, quotation.salesperson_ids)
      salespersonFields = { salesperson_ids: ids, salesperson: text }
    } catch {
      salespersonFields = {}
    }
  }

  // Pending items: what the stock can't cover stays pending on the challan
  if (!isWalkin && isPendingItemsEnabled(await getTenant())) {
    const ids = [...new Set(challanItems.map(i => i.inventory_id).filter(Boolean))]
    if (ids.length) {
      const { data: rows, error: sErr } = await supabase.from('inventory').select('id, quantity').eq('tenant_id', tenantId).in('id', ids)
      if (sErr) return { error: sErr.message }
      const left = new Map((rows || []).map(r => [r.id, Math.max(0, Number(r.quantity) || 0)]))
      for (const i of challanItems) {
        if (!i.inventory_id) continue
        const goesOut = Math.min(i.quantity, left.get(i.inventory_id) || 0)
        left.set(i.inventory_id, (left.get(i.inventory_id) || 0) - goesOut)
        i.pending_quantity = i.quantity - goesOut
      }
    }
  }

  const { data: challan, error: cErr } = await supabase
    .from('challans')
    .insert([{
      ...salespersonFields,
      tenant_id: tenantId,
      challan_number: challanNumber,
      customer_name: quotation.customer_name,
      customer_id: isWalkin ? walkinCustomerId : (quotation.customer_id || null),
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
      igst_percentage: quotation.igst_percentage || 0,
      igst_amount: quotation.igst_amount || 0,
      transport_charges: quotation.transport_charges,
      labour_charges: quotation.labour_charges,
      lumpsum_discount: quotation.lumpsum_discount || 0,
      total_amount: quotation.total_amount,
      notes: quotation.notes,
      is_walkin: !!isWalkin,
      tax_includes_charges: !!quotation.tax_includes_charges,
      show_discounted_rate: !!quotation.show_discounted_rate,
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
      deductById.set(i.inventory_id, (deductById.get(i.inventory_id) || 0) + deliveredQty(i))
    }
    await Promise.all(
      [...deductById].map(([id, deduct]) => {
        const newQty = Math.max(0, (qtyById.get(id) || 0) - deduct)
        return supabase.from('inventory').update({ quantity: newQty }).eq('id', id)
      })
    )
  }

  // Linked walk-in: record the paid-at-counter payment (see lib/walkin-customers)
  if (isWalkin && walkinCustomerId && Number(quotation.total_amount) > 0) {
    try {
      const paymentId = await recordWalkinPayment(supabase, tenantId, {
        customerId: walkinCustomerId,
        amount: Number(quotation.total_amount),
        date: challan.date,
        receiptNumber: challanNumber,
      })
      await supabase
        .from('challans')
        .update({ linked_payment_id: paymentId })
        .eq('id', challan.id)
        .eq('tenant_id', tenantId)
    } catch (err) {
      return { error: err.message }
    }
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
