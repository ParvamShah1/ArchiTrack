'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenant, getTenantId } from '@/lib/tenant'
import { featureOffError, walkinOffError } from '@/lib/feature-guard'
import { salespersonFieldsFromForm, attachSalespersonNames } from '@/lib/salespersons'
import { normalizeRateUnit } from '@/lib/units'
import { revalidatePath } from 'next/cache'
import { receiptOfPayment } from '@/lib/receipt-guard'
import { permissionError } from '@/lib/permission-guard'
import { isPendingItemsEnabled, checkPendingLinks, cleanPendingQuantities, deliveredQty, pendingFingerprint, stockShortError, stockTaken } from '@/lib/pending-items'
import { transliterateToHindi } from '@/lib/transliterate'
import { isWalkinSavingEnabled, resolveWalkinCustomer, recordWalkinPayment } from '@/lib/walkin-customers'
import { learnItemNames } from '@/lib/item-names'
import { checkEditKeepsReturns } from './returns'

// Get all challans (kept for any caller that needs the full list with items)
export async function getChallans() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('challans')
    .select(`
      *,
      challan_items(*)
    `)
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Error fetching challans:', error)
    return []
  }

  return data
}

const CHALLANS_PAGE_SIZE = 50

// Paginated list view — selects only the columns the list needs and fetches
// just the item count rather than every challan_item row.
export async function getChallansPage({ page = 1, pageSize = CHALLANS_PAGE_SIZE, search = '' } = {}) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * pageSize
  const to = from + pageSize - 1

  let query = supabase
    .from('challans')
    .select(
      'id, challan_number, customer_name, salesperson, customer_id, date, total_amount, advance_paid, is_walkin, signed_copy_received, created_at, challan_items(count)',
      { count: 'estimated' }
    )
    .eq('tenant_id', tenantId)

  if (search) {
    // Strip PostgREST OR/ilike meta chars to keep the query safe
    const cleaned = search.replace(/[%_,()]/g, '').trim()
    if (cleaned) {
      query = query.or(
        `challan_number.ilike.%${cleaned}%,customer_name.ilike.%${cleaned}%,salesperson.ilike.%${cleaned}%`
      )
    }
  }

  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .range(from, to)

  if (error) {
    console.error('Error fetching challans page:', error)
    return { data: [], count: 0, page: safePage, pageSize }
  }

  const normalized = (data || []).map(c => ({
    ...c,
    items_count: c.challan_items?.[0]?.count || 0,
  }))

  return { data: normalized, count: count || 0, page: safePage, pageSize }
}

// Get single challan
// `withReturns` also loads the goods returns recorded against it (challan.returns,
// newest first) in the same request.
export async function getChallan(id, { withReturns = false } = {}) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return null

  const { data, error } = await supabase
    .from('challans')
    .select(`
      *,
      challan_items(*),
      letterhead:tenant_letterheads(*),
      customer_info:customers(gstin)${withReturns ? ', returns:challan_returns(*, challan_return_items(*))' : ''}
    `)
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .single()

  if (error) {
    console.error('Error fetching challan:', error)
    return null
  }

  if (withReturns) {
    const newestFirst = (a, b) =>
      (b.return_date || '').localeCompare(a.return_date || '') || (b.created_at || '').localeCompare(a.created_at || '')
    data.returns = (data.returns || []).sort(newestFirst)
  }

  // Linked salespersons print with their current names from the list
  return attachSalespersonNames(supabase, tenantId, data)
}

// Get several challans (with items) by id — used for the combined PDF
export async function getChallansByIds(ids) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return []
  if (!Array.isArray(ids) || ids.length === 0) return []

  const { data, error } = await supabase
    .from('challans')
    .select(`
      *,
      challan_items(*)
    `)
    .eq('tenant_id', tenantId)
    .in('id', ids.slice(0, 50))
    .order('date', { ascending: true })
    .order('challan_number', { ascending: true })

  if (error) {
    console.error('Error fetching challans by ids:', error)
    return []
  }

  return attachSalespersonNames(supabase, tenantId, data)
}

// Get next challan number (race-safe via DB function)
export async function getNextChallanNumber() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .rpc('next_challan_number', { p_tenant_id: tenantId })

  if (error) {
    console.error('Error getting next challan number:', error)
    return '001'
  }

  return data
}

// Create challan
export async function createChallan(formData) {
  const featureOff = await featureOffError('challans')
  if (featureOff) return { error: featureOff }
  const denied = await permissionError('challans.create')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  try {
    // Challan number.
    // The create form pre-fills this field with the number that was free when
    // the page loaded and always submits it, so a submitted value is NOT proof
    // the user typed one. Compare it against that prefill: only a genuinely
    // edited value counts as a manual override (lets a shop match a pre-printed
    // book). Everything else is allocated HERE, at save time, by the
    // advisory-locked next_challan_number() RPC.
    //
    // Trusting the submitted value unconditionally is what let several devices
    // with the create page open all claim the same number; whoever saved second
    // was told to "pick a different number", typed one ahead of the sequence,
    // and every number in between was skipped for good.
    const typedNumber = formData.get('challan_number')?.trim()
    const prefilledNumber = formData.get('prefilled_challan_number')?.trim()
    const isManualNumber = Boolean(typedNumber) && typedNumber !== prefilledNumber
    let challanNumber = isManualNumber ? typedNumber : await getNextChallanNumber()

    // Parse items from form data
    const itemsJson = formData.get('items')
    const items = JSON.parse(itemsJson)
    await checkPendingLinks(supabase, tenantId, items)

    // Pending items: a line bills the full order; only quantity − pending_quantity
    // leaves the stock now. Stock is checked before anything is saved.
    const pendingOn = isPendingItemsEnabled(await getTenant())
    cleanPendingQuantities(items, pendingOn)
    if (pendingOn) {
      const short = await stockShortError(supabase, tenantId, items)
      if (short) return { error: short }
    }

    // Get tax, transport, and labour values
    // IGST (inter-state) replaces CGST + SGST — never both on one bill
    const igstPercentage = Math.max(parseFloat(formData.get('igst_percentage')) || 0, 0)
    const cgstPercentage = igstPercentage > 0 ? 0 : (parseFloat(formData.get('cgst_percentage')) || 0)
    const sgstPercentage = igstPercentage > 0 ? 0 : (parseFloat(formData.get('sgst_percentage')) || 0)
    const transportCharges = parseFloat(formData.get('transport_charges')) || 0
    const labourCharges = parseFloat(formData.get('labour_charges')) || 0
    const taxIncludesCharges = formData.get('tax_includes_charges') === 'true'
    const showDiscountedRate = formData.get('show_discounted_rate') === 'true'

    // Calculate subtotal (items only)
    const subtotal = items.reduce((sum, item) => sum + (item.amount || 0), 0)

    // Tax base: either subtotal alone, or subtotal + transport + labour
    const taxBase = taxIncludesCharges
      ? subtotal + transportCharges + labourCharges
      : subtotal
    const cgstAmount = (taxBase * cgstPercentage) / 100
    const sgstAmount = (taxBase * sgstPercentage) / 100
    const igstAmount = (taxBase * igstPercentage) / 100

    // Whole-bill discount is the LAST line on the bill, so it comes off the grand
    // total after charges and tax — it does not change the GST base. Clamped to the
    // pre-discount total so the challan can never go negative.
    const grossTotal = subtotal + transportCharges + labourCharges + cgstAmount + sgstAmount + igstAmount
    const lumpsumDiscount = Math.min(
      Math.max(parseFloat(formData.get('lumpsum_discount')) || 0, 0),
      grossTotal
    )

    // Round the grand total to the nearest rupee (subtotal/GST/charges stay exact);
    // the print derives the round-off adjustment from these stored components.
    const totalAmount = Math.round(grossTotal - lumpsumDiscount)

    // Advance payment at challan creation
    const advancePaid = parseFloat(formData.get('advance_paid')) || 0
    const advancePaymentMethod = (formData.get('advance_payment_method') || '').trim() || null
    if (advancePaid < 0) return { error: 'Advance cannot be negative' }
    if (advancePaid > totalAmount + 0.001) return { error: 'Advance cannot exceed total' }
    let customerId = formData.get('customer_id') || null
    const isWalkin = formData.get('is_walkin') === 'true'
    if (isWalkin) {
      const walkinOff = await walkinOffError()
      if (walkinOff) return { error: walkinOff }
    }

    // Walk-ins carry no customer unless the tenant saves walk-in customers —
    // then link the picked suggestion, or save a new customer.
    if (isWalkin) {
      customerId = (await isWalkinSavingEnabled(supabase, tenantId))
        ? await resolveWalkinCustomer(supabase, tenantId, {
            selectedId: customerId,
            name: formData.get('customer_name'),
            phone: formData.get('phone'),
            address: formData.get('site_address'),
          })
        : null
    }

    // Optional: show the site address transliterated to Hindi on the printed challan.
    const siteAddress = formData.get('site_address')
    const siteAddressInHindi = formData.get('site_address_in_hindi') === 'true'
    const siteAddressHi = siteAddressInHindi ? await transliterateToHindi(siteAddress) : null

    // Salesperson: picked from the list when the feature is on, else typed text
    const salespersonFields = await salespersonFieldsFromForm(supabase, tenantId, formData)

    // Create challan
    const challanRow = {
      tenant_id: tenantId,
      customer_name: formData.get('customer_name'),
      customer_id: customerId,
      site_id: formData.get('site_id') || null,
      site_address: siteAddress,
      site_address_hi: siteAddressHi,
      site_address_in_hindi: siteAddressInHindi,
      phone: formData.get('phone'),
      additional_phone: formData.get('additional_phone'),
      ...salespersonFields,
      date: formData.get('date'),
      subtotal: subtotal,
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
      is_walkin: isWalkin,
      tax_includes_charges: taxIncludesCharges,
      show_discounted_rate: showDiscountedRate,
      advance_paid: advancePaid,
      advance_payment_method: advancePaid > 0 ? advancePaymentMethod : null,
      letterhead_id: formData.get('letterhead_id') || null,
    }

    // Insert, re-allocating the number if we lose a duplicate-number race
    // (two devices saving in the same instant). Retrying keeps the series
    // gap-free instead of pushing the user to hand-pick a number, which is
    // what dragged the sequence forward and skipped blocks of numbers.
    let challan = null
    let challanError = null

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const result = await supabase
        .from('challans')
        .insert([{ ...challanRow, challan_number: challanNumber }])
        .select()
        .single()

      challan = result.data
      challanError = result.error

      if (!challanError || challanError.code !== '23505') break
      // A number the user typed themselves is never silently replaced.
      if (isManualNumber) break
      challanNumber = await getNextChallanNumber()
    }

    if (challanError) {
      if (challanError.code === '23505') {
        return { error: `Challan number "${challanNumber}" is already used. Pick a different number.` }
      }
      return { error: challanError.message }
    }

    // If there's an advance and a real customer (not walk-in), write it to the
    // customer's payment ledger so balances stay in sync.
    if (advancePaid > 0 && !isWalkin && customerId) {
      const { data: payment, error: payErr } = await supabase
        .from('payments')
        .insert([{
          tenant_id: tenantId,
          customer_id: customerId,
          amount: advancePaid,
          payment_date: formData.get('date'),
          payment_method: advancePaymentMethod || 'Cash',
          notes: `Advance against Challan #${challanNumber}`,
        }])
        .select('id')
        .single()

      if (payErr) {
        return { error: 'Failed to record payment: ' + payErr.message }
      }

      await supabase
        .from('challans')
        .update({ linked_payment_id: payment.id })
        .eq('id', challan.id)
        .eq('tenant_id', tenantId)
    }

    // Linked walk-in: paid in full at the counter, so record the matching
    // payment — the receipt then nets to zero on the customer's balance.
    if (isWalkin && customerId && totalAmount > 0) {
      const paymentId = await recordWalkinPayment(supabase, tenantId, {
        customerId,
        amount: totalAmount,
        date: formData.get('date'),
        receiptNumber: challanNumber,
      })
      await supabase
        .from('challans')
        .update({ linked_payment_id: paymentId })
        .eq('id', challan.id)
        .eq('tenant_id', tenantId)
    }

    // Batch-insert all challan items in one call
    const { error: itemsError } = await supabase
      .from('challan_items')
      .insert(items.map(item => ({
        tenant_id: tenantId,
        challan_id: challan.id,
        description: item.description,
        quantity: item.quantity,
        pending_quantity: item.pending_quantity,
        rate: item.rate,
        rate_unit: normalizeRateUnit(item.rate_unit),
        discount_type: item.discount_type === 'percentage' ? 'percentage' : 'amount',
        discount_value: parseFloat(item.discount_value) || 0,
        amount: item.amount,
        inventory_id: item.inventory_id || null,
        // Line made from a customer's pending item (Pending items)
        ...(item.pending_item_id ? { pending_item_id: item.pending_item_id } : {}),
      })))

    if (itemsError) {
      return { error: itemsError.message }
    }

    // Names typed on stock lines become suggestions next time (Item names feature)
    await learnItemNames(supabase, tenantId, items)

    // Batch-deduct inventory: fetch all affected rows once, compute deltas, then upsert
    const inventoryDeductions = items.filter(i => i.inventory_id && deliveredQty(i) > 0)
    if (inventoryDeductions.length > 0) {
      const invIds = [...new Set(inventoryDeductions.map(i => i.inventory_id))]

      const { data: invRows, error: invFetchError } = await supabase
        .from('inventory')
        .select('id, quantity')
        .in('id', invIds)

      if (invFetchError) {
        return { error: 'Failed to fetch inventory: ' + invFetchError.message }
      }

      const qtyById = new Map(invRows.map(r => [r.id, r.quantity]))
      // Sum requested deductions per inventory_id (same product may appear on multiple lines)
      const deductById = new Map()
      for (const i of inventoryDeductions) {
        deductById.set(i.inventory_id, (deductById.get(i.inventory_id) || 0) + deliveredQty(i))
      }

      const updates = []
      for (const [id, deduct] of deductById) {
        const newQty = (qtyById.get(id) || 0) - deduct
        if (newQty < 0) {
          const offending = items.find(it => it.inventory_id === id)
          return { error: `Insufficient stock for ${offending?.description || 'item'}` }
        }
        updates.push({ id, quantity: newQty })
      }

      // Parallel single-row updates — Supabase has no atomic batch update for non-keyed columns
      const updateResults = await Promise.all(
        updates.map(u =>
          supabase.from('inventory').update({ quantity: u.quantity }).eq('id', u.id)
        )
      )
      const updateErr = updateResults.find(r => r.error)
      if (updateErr) {
        return { error: 'Failed to update inventory: ' + updateErr.error.message }
      }
    }

    revalidatePath('/dashboard/challans')
    revalidatePath('/dashboard')
    if (customerId) {
      revalidatePath(`/dashboard/customers/${customerId}/payments`)
      revalidatePath('/dashboard/customers')
    }
    return { success: true, challanId: challan.id }
  } catch (error) {
    return { error: error.message }
  }
}

// Update challan
export async function updateChallan(challanId, formData) {
  const featureOff = await featureOffError('challans')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const denied = await permissionError('challans.edit')
  if (denied) return { error: denied }

  try {
    // Parse new items from form data
    const itemsJson = formData.get('items')
    const newItems = JSON.parse(itemsJson)
    await checkPendingLinks(supabase, tenantId, newItems)

    // Goods returns: the edit must keep at least what was already returned
    const returnsConflict = await checkEditKeepsReturns(challanId, newItems)
    if (returnsConflict) return { error: returnsConflict }

    // Get existing challan with items
    const { data: existingChallan, error: fetchError } = await supabase
      .from('challans')
      .select('*, challan_items(*)')
      .eq('id', challanId)
      .eq('tenant_id', tenantId)
      .single()

    if (fetchError) {
      return { error: 'Failed to fetch challan: ' + fetchError.message }
    }

    // An advance that is in accounting as a receipt must stay as it is: this
    // save would otherwise delete that payment and record a new one.
    const advanceReceipt = await receiptOfPayment(supabase, tenantId, existingChallan.linked_payment_id)
    if (advanceReceipt) {
      const same = Number(formData.get('advance_paid') || 0) === Number(existingChallan.advance_paid)
        && (formData.get('advance_payment_method') || 'Cash') === (existingChallan.advance_payment_method || 'Cash')
        && formData.get('date') === existingChallan.date
        && (formData.get('customer_id') || null) === existingChallan.customer_id
        && (formData.get('is_walkin') === 'true') === !!existingChallan.is_walkin
      if (!same || existingChallan.is_walkin) {
        return { error: `The payment on this challan is in accounting as receipt ${advanceReceipt.receipt_number}. Cancel that receipt first, or leave the customer, date and advance as they were.` }
      }
    }

    // Pending items (see createChallan). A challan that already has pending
    // goods keeps them even if the feature was switched off since.
    const pendingOn = isPendingItemsEnabled(await getTenant())
      || existingChallan.challan_items.some(i => Number(i.pending_quantity) > 0)
    cleanPendingQuantities(newItems, pendingOn)
    if (pendingOn) {
      // Goods delivered since the edit page was opened would be undone by this save
      const seen = formData.get('seen_pending')
      if (seen !== null && seen !== pendingFingerprint(existingChallan.challan_items)) {
        return { error: 'This challan was changed after you opened it (for example, pending goods were delivered). Reload the page and make your edit again.' }
      }
      const short = await stockShortError(supabase, tenantId, newItems, stockTaken(existingChallan.challan_items))
      if (short) return { error: short }
    }

    // 1. Restore inventory for old items — batch fetch + parallel updates
    const oldDeductions = existingChallan.challan_items.filter(i => i.inventory_id && deliveredQty(i) > 0)
    if (oldDeductions.length > 0) {
      const oldIds = [...new Set(oldDeductions.map(i => i.inventory_id))]
      const { data: oldRows } = await supabase
        .from('inventory')
        .select('id, quantity')
        .in('id', oldIds)

      const oldQtyById = new Map((oldRows || []).map(r => [r.id, r.quantity]))
      const restoreById = new Map()
      for (const i of oldDeductions) {
        restoreById.set(i.inventory_id, (restoreById.get(i.inventory_id) || 0) + deliveredQty(i))
      }

      await Promise.all(
        [...restoreById].map(([id, restore]) =>
          supabase
            .from('inventory')
            .update({ quantity: (oldQtyById.get(id) || 0) + restore })
            .eq('id', id)
        )
      )
    }

    // 2. Delete old challan items
    const { error: deleteItemsError } = await supabase
      .from('challan_items')
      .delete()
      .eq('challan_id', challanId)
      .eq('tenant_id', tenantId)

    if (deleteItemsError) {
      return { error: 'Failed to delete old items: ' + deleteItemsError.message }
    }

    // 3. Calculate new totals
    // IGST (inter-state) replaces CGST + SGST — never both on one bill
    const igstPercentage = Math.max(parseFloat(formData.get('igst_percentage')) || 0, 0)
    const cgstPercentage = igstPercentage > 0 ? 0 : (parseFloat(formData.get('cgst_percentage')) || 0)
    const sgstPercentage = igstPercentage > 0 ? 0 : (parseFloat(formData.get('sgst_percentage')) || 0)
    const transportCharges = parseFloat(formData.get('transport_charges')) || 0
    const labourCharges = parseFloat(formData.get('labour_charges')) || 0
    const taxIncludesCharges = formData.get('tax_includes_charges') === 'true'
    const showDiscountedRate = formData.get('show_discounted_rate') === 'true'

    const subtotal = newItems.reduce((sum, item) => sum + (item.amount || 0), 0)
    const taxBase = taxIncludesCharges
      ? subtotal + transportCharges + labourCharges
      : subtotal
    const cgstAmount = (taxBase * cgstPercentage) / 100
    const sgstAmount = (taxBase * sgstPercentage) / 100
    const igstAmount = (taxBase * igstPercentage) / 100
    // Whole-bill discount comes off the grand total, after tax (see createChallan).
    const grossTotal = subtotal + transportCharges + labourCharges + cgstAmount + sgstAmount + igstAmount
    const lumpsumDiscount = Math.min(
      Math.max(parseFloat(formData.get('lumpsum_discount')) || 0, 0),
      grossTotal
    )
    // Round the grand total to the nearest rupee (subtotal/GST/charges stay exact).
    const totalAmount = Math.round(grossTotal - lumpsumDiscount)

    // 3a. Advance payment handling
    const advancePaid = parseFloat(formData.get('advance_paid')) || 0
    const advancePaymentMethod = (formData.get('advance_payment_method') || '').trim() || null
    if (advancePaid < 0) return { error: 'Advance cannot be negative' }
    if (advancePaid > totalAmount + 0.001) return { error: 'Advance cannot exceed total' }
    let customerId = formData.get('customer_id') || null
    const isWalkin = formData.get('is_walkin') === 'true'
    // An existing walk-in receipt can stay one; a challan can't become one
    if (isWalkin && !existingChallan.is_walkin) {
      const walkinOff = await walkinOffError()
      if (walkinOff) return { error: walkinOff }
    }

    // Walk-in: with the feature on, link the picked/kept/new customer. With
    // it off, keep whatever link the receipt already had (don't orphan history).
    if (isWalkin) {
      if (await isWalkinSavingEnabled(supabase, tenantId)) {
        customerId = await resolveWalkinCustomer(supabase, tenantId, {
          selectedId: customerId,
          currentId: existingChallan.is_walkin ? existingChallan.customer_id : null,
          name: formData.get('customer_name'),
          phone: formData.get('phone'),
          address: formData.get('site_address'),
        })
      } else {
        customerId = existingChallan.is_walkin ? existingChallan.customer_id : null
      }
    }

    // Wipe any previously-linked payment row — we'll recreate it if still applicable
    if (existingChallan.linked_payment_id && !advanceReceipt) {
      await supabase
        .from('payments')
        .delete()
        .eq('id', existingChallan.linked_payment_id)
        .eq('tenant_id', tenantId)
    }

    let newLinkedPaymentId = advanceReceipt ? existingChallan.linked_payment_id : null
    if (!advanceReceipt && advancePaid > 0 && !isWalkin && customerId) {
      const { data: payment, error: payErr } = await supabase
        .from('payments')
        .insert([{
          tenant_id: tenantId,
          customer_id: customerId,
          amount: advancePaid,
          payment_date: formData.get('date'),
          payment_method: advancePaymentMethod || 'Cash',
          notes: `Advance against Challan #${existingChallan.challan_number}`,
        }])
        .select('id')
        .single()
      if (payErr) return { error: 'Failed to record payment: ' + payErr.message }
      newLinkedPaymentId = payment.id
    }

    if (isWalkin && customerId && totalAmount > 0) {
      newLinkedPaymentId = await recordWalkinPayment(supabase, tenantId, {
        customerId,
        amount: totalAmount,
        date: formData.get('date'),
        receiptNumber: formData.get('challan_number')?.trim() || existingChallan.challan_number,
      })
    }

    // Optional: show the site address transliterated to Hindi on the printed challan.
    // Re-convert only when newly enabled or the address changed; otherwise keep the stored Hindi.
    const siteAddress = formData.get('site_address')
    const siteAddressInHindi = formData.get('site_address_in_hindi') === 'true'
    let siteAddressHi = null
    if (siteAddressInHindi) {
      const addressChanged = (existingChallan.site_address || '') !== (siteAddress || '')
      const needsConversion = addressChanged || !existingChallan.site_address_hi || !existingChallan.site_address_in_hindi
      siteAddressHi = needsConversion
        ? await transliterateToHindi(siteAddress)
        : existingChallan.site_address_hi
    }

    // Salesperson: picked from the list when the feature is on, else typed text
    const salespersonFields = await salespersonFieldsFromForm(supabase, tenantId, formData)

    // 4. Update challan record
    const { error: updateError } = await supabase
      .from('challans')
      .update({
        ...(formData.get('challan_number')?.trim()
          ? { challan_number: formData.get('challan_number').trim() }
          : {}),
        customer_name: formData.get('customer_name'),
        customer_id: customerId,
        site_id: formData.get('site_id') || null,
        site_address: siteAddress,
        site_address_hi: siteAddressHi,
        site_address_in_hindi: siteAddressInHindi,
        phone: formData.get('phone'),
        additional_phone: formData.get('additional_phone'),
        ...salespersonFields,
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
        is_walkin: isWalkin,
        tax_includes_charges: taxIncludesCharges,
        show_discounted_rate: showDiscountedRate,
        advance_paid: advancePaid,
        advance_payment_method: advancePaid > 0 ? advancePaymentMethod : null,
        letterhead_id: formData.get('letterhead_id') || null,
        linked_payment_id: newLinkedPaymentId,
      })
      .eq('id', challanId)
      .eq('tenant_id', tenantId)

    if (updateError) {
      if (updateError.code === '23505') {
        return { error: `Challan number "${formData.get('challan_number')?.trim()}" is already used. Pick a different number.` }
      }
      return { error: updateError.message }
    }

    // 5. Batch-insert new challan items
    const { error: newItemsError } = await supabase
      .from('challan_items')
      .insert(newItems.map(item => ({
        tenant_id: tenantId,
        challan_id: challanId,
        description: item.description,
        quantity: item.quantity,
        pending_quantity: item.pending_quantity,
        rate: item.rate,
        rate_unit: normalizeRateUnit(item.rate_unit),
        discount_type: item.discount_type === 'percentage' ? 'percentage' : 'amount',
        discount_value: parseFloat(item.discount_value) || 0,
        amount: item.amount,
        inventory_id: item.inventory_id || null,
        // Line made from a customer's pending item (Pending items)
        ...(item.pending_item_id ? { pending_item_id: item.pending_item_id } : {}),
      })))

    if (newItemsError) {
      return { error: newItemsError.message }
    }

    // Returns follow the challan's customer, so their credit moves with it
    if ((existingChallan.customer_id || null) !== (customerId || null)) {
      const { error: retErr } = await supabase
        .from('challan_returns')
        .update({ customer_id: customerId })
        .eq('challan_id', challanId)
        .eq('tenant_id', tenantId)
      if (retErr && retErr.code !== '42P01' && retErr.code !== 'PGRST205') {
        console.error('Error moving challan returns to new customer:', retErr)
      }
    }

    // Names typed on stock lines become suggestions next time (Item names feature)
    await learnItemNames(supabase, tenantId, newItems)

    // 6. Batch-deduct inventory for the new items
    const newDeductions = newItems.filter(i => i.inventory_id && deliveredQty(i) > 0)
    if (newDeductions.length > 0) {
      const newIds = [...new Set(newDeductions.map(i => i.inventory_id))]

      const { data: newRows, error: newFetchErr } = await supabase
        .from('inventory')
        .select('id, quantity')
        .in('id', newIds)

      if (newFetchErr) {
        return { error: 'Failed to fetch inventory: ' + newFetchErr.message }
      }

      const newQtyById = new Map(newRows.map(r => [r.id, r.quantity]))
      const deductById = new Map()
      for (const i of newDeductions) {
        deductById.set(i.inventory_id, (deductById.get(i.inventory_id) || 0) + deliveredQty(i))
      }

      const updates = []
      for (const [id, deduct] of deductById) {
        const finalQty = (newQtyById.get(id) || 0) - deduct
        if (finalQty < 0) {
          const offending = newItems.find(it => it.inventory_id === id)
          return { error: `Insufficient stock for ${offending?.description || 'item'}` }
        }
        updates.push({ id, quantity: finalQty })
      }

      const results = await Promise.all(
        updates.map(u =>
          supabase.from('inventory').update({ quantity: u.quantity }).eq('id', u.id)
        )
      )
      const errRes = results.find(r => r.error)
      if (errRes) {
        return { error: 'Failed to update inventory: ' + errRes.error.message }
      }
    }

    revalidatePath('/dashboard/challans')
    revalidatePath('/dashboard')
    if (customerId) {
      revalidatePath(`/dashboard/customers/${customerId}/payments`)
      revalidatePath('/dashboard/customers')
    }
    if (existingChallan.customer_id && existingChallan.customer_id !== customerId) {
      // Old customer ledger also needs a refresh if we moved the challan
      revalidatePath(`/dashboard/customers/${existingChallan.customer_id}/payments`)
    }
    return { success: true, challanId }
  } catch (error) {
    return { error: error.message }
  }
}

// Delete challan - owner only. Stock is left as it is unless `restoreStock`
// is set (the "Put the stock back" tick in the delete popup, off by default):
// then every line picked from stock adds its quantity back to that stock row
// (the same warehouse it came out of). Typed-in lines have no stock to return.
export async function deleteChallan(id, { restoreStock = false } = {}) {
  const featureOff = await featureOffError('challans')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const denied = await permissionError('challans.delete')
  if (denied) return { error: denied }

  // Pull the linked_payment_id + customer_id before deleting so we can clean up
  // the customer ledger entry that was created with this challan.
  const { data: existing } = await supabase
    .from('challans')
    .select('linked_payment_id, customer_id')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .maybeSingle()

  const receipt = await receiptOfPayment(supabase, tenantId, existing?.linked_payment_id)
  if (receipt) return { error: `The payment on this challan is in accounting as receipt ${receipt.receipt_number}. Cancel that receipt first.` }

  // Lines to put back, read before the delete removes them
  let restoreById = new Map()
  if (restoreStock) {
    const { data: lines, error: linesError } = await supabase
      .from('challan_items')
      .select('inventory_id, quantity, pending_quantity')
      .eq('challan_id', id)
      .eq('tenant_id', tenantId)
    if (linesError) return { error: linesError.message }
    // Goods still pending never left the stock, so only the delivered part goes back
    restoreById = stockTaken(lines)
  }

  const { error } = await supabase
    .from('challans')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) {
    // challan_returns.challan_id is ON DELETE RESTRICT
    if (error.code === '23503' && /challan_returns/.test(error.message || '')) {
      return { error: 'This challan has goods returns recorded. Delete its returns first.' }
    }
    return { error: error.message }
  }

  if (existing?.linked_payment_id) {
    await supabase
      .from('payments')
      .delete()
      .eq('id', existing.linked_payment_id)
      .eq('tenant_id', tenantId)
  }

  // Put the stock back (only after the challan is really gone)
  let stockWarning = null
  let restoredItems = 0
  if (restoreById.size) {
    const { data: invRows, error: invError } = await supabase
      .from('inventory')
      .select('id, quantity')
      .eq('tenant_id', tenantId)
      .in('id', [...restoreById.keys()])
    if (invError) {
      stockWarning = `The challan was deleted, but its stock could not be put back: ${invError.message}`
    } else {
      const results = await Promise.all((invRows || []).map(row =>
        supabase.from('inventory')
          .update({ quantity: (Number(row.quantity) || 0) + restoreById.get(row.id) })
          .eq('tenant_id', tenantId)
          .eq('id', row.id)
      ))
      restoredItems = results.filter(x => !x.error).length
      const failed = results.length - restoredItems
      const missing = restoreById.size - (invRows || []).length
      if (failed || missing) {
        stockWarning = `The challan was deleted. Stock was put back for ${restoredItems} of ${restoreById.size} items; ${failed + missing} could not be updated (an item may have been removed from Inventory).`
      }
    }
    revalidatePath('/dashboard/inventory', 'layout')
  }

  revalidatePath('/dashboard/challans')
  revalidatePath('/dashboard')
  if (existing?.customer_id) {
    revalidatePath(`/dashboard/customers/${existing.customer_id}/payments`)
    revalidatePath('/dashboard/customers')
  }
  return { success: true, restoredItems, warning: stockWarning }
}

// Mark whether the signed copy of a challan has been received (per-tenant opt-in feature)
export async function setSignedCopyReceived(id, received) {
  const featureOff = await featureOffError('challans')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const denied = await permissionError('challans.edit')
  if (denied) return { error: denied }

  const { data: tenant } = await supabase
    .from('tenants')
    .select('track_signed_challans')
    .eq('id', tenantId)
    .single()

  if (!tenant?.track_signed_challans) {
    return { error: 'Signed challan tracking is not enabled for this business' }
  }

  const { error } = await supabase
    .from('challans')
    .update({
      signed_copy_received: !!received,
      signed_copy_received_at: received ? new Date().toISOString() : null
    })
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/challans')
  return { success: true }
}
