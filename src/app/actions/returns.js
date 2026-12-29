'use server'

// Goods returns against a delivery challan (see database/add_challan_returns.sql).
// Part of Challans, so every tenant with Challans on has it.

import { taxInvoiceOf } from '@/lib/tax-invoice'
import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { featureOffError } from '@/lib/feature-guard'
import { revalidatePath } from 'next/cache'
import { permissionError } from '@/lib/permission-guard'
import { creditNotesOfReturns } from '@/lib/return-credit-notes'
import { returnableLines, returnLineKey, returnTotals } from '@/lib/returns'

const RETURN_SELECT = '*, challan_return_items(*)'

function revalidateReturnPaths(challanId, customerId) {
  revalidatePath('/dashboard/challans')
  revalidatePath(`/dashboard/challans/${challanId}`)
  revalidatePath('/dashboard')
  revalidatePath('/dashboard/inventory', 'layout')
  revalidatePath('/dashboard/accounting', 'layout')
  if (customerId) {
    revalidatePath('/dashboard/customers')
    revalidatePath(`/dashboard/customers/${customerId}/payments`)
  }
}

/** Returns recorded against one challan, newest first. */
export async function getReturnsForChallan(challanId) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return []

  const { data, error } = await supabase
    .from('challan_returns')
    .select(RETURN_SELECT)
    .eq('tenant_id', tenantId)
    .eq('challan_id', challanId)
    .order('return_date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) {
    // Table missing until add_challan_returns.sql is applied: show no returns
    if (error.code !== '42P01' && error.code !== 'PGRST205') console.error('Error fetching returns:', error)
    return []
  }
  return data || []
}

/** Challan + what can still be returned from it, for the return form. */
export async function getChallanForReturn(challanId) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return null

  const { data: challan, error } = await supabase
    .from('challans')
    .select('*, challan_items(*)')
    .eq('id', challanId)
    .eq('tenant_id', tenantId)
    .single()
  if (error || !challan) return null

  const returns = await getReturnsForChallan(challanId)
  const lines = returnableLines(challan.challan_items, returns.flatMap(r => r.challan_return_items || []))
  return { challan, returns, lines, taxInvoice: await taxInvoiceOf(supabase, tenantId, challan) }
}

async function nextReturnNumber(supabase, tenantId) {
  const { data } = await supabase
    .from('challan_returns')
    .select('return_number')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(20)
  const highest = (data || []).reduce((max, r) => {
    const n = parseInt(String(r.return_number).replace(/\D/g, ''), 10)
    return Number.isFinite(n) && n > max ? n : max
  }, 0)
  return highest + 1
}

const formatReturnNumber = (n) => `R-${String(n).padStart(3, '0')}`

/**
 * Record goods returned against a challan.
 * formData: lines (JSON [{ key, quantity }]), return_date, reason, restock ('true'/'false')
 */
export async function createChallanReturn(challanId, formData) {
  const featureOff = await featureOffError('challans')
  if (featureOff) return { error: featureOff }

  const denied = await permissionError('challans.returns')
  if (denied) return { error: denied }

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  let requested
  try {
    requested = JSON.parse(formData.get('lines') || '[]')
  } catch {
    return { error: 'Invalid return lines' }
  }
  requested = (Array.isArray(requested) ? requested : [])
    .map(l => ({ key: String(l.key || ''), quantity: Number(l.quantity) || 0 }))
    .filter(l => l.quantity > 0)
  if (requested.length === 0) return { error: 'Enter a quantity for at least one item' }

  const returnDate = formData.get('return_date') || new Date().toISOString().split('T')[0]
  const reason = (formData.get('reason') || '').trim() || null
  const restock = formData.get('restock') !== 'false'

  const context = await getChallanForReturn(challanId)
  if (!context) return { error: 'Challan not found' }
  const { challan, returns, lines } = context

  if (returnDate < challan.date) return { error: 'Return date cannot be before the challan date' }

  const lineByKey = new Map(lines.map(l => [l.key, l]))
  const returnItems = []
  for (const req of requested) {
    const line = lineByKey.get(req.key)
    if (!line) return { error: 'An item is no longer on this challan. Reload and try again.' }
    if (req.quantity > line.returnable + 1e-9) {
      return { error: `Only ${line.returnable} of "${line.description}" can be returned` }
    }
    returnItems.push({
      inventory_id: line.inventory_id,
      description: line.description,
      quantity: req.quantity,
      rate: Math.round(line.rate * 10000) / 10000,
      amount: Math.round(line.rate * req.quantity * 100) / 100,
    })
  }

  const totals = returnTotals(challan, returnItems)
  // Never credit more than the challan was billed for, across all its returns
  const alreadyCredited = returns.reduce((s, r) => s + (Number(r.total_amount) || 0), 0)
  totals.total_amount = Math.max(Math.min(totals.total_amount, (Number(challan.total_amount) || 0) - alreadyCredited), 0)

  const { data: { user } } = await supabase.auth.getUser()

  // Insert, retrying the number if two returns are saved at the same moment
  let created = null
  let number = await nextReturnNumber(supabase, tenantId)
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data, error } = await supabase
      .from('challan_returns')
      .insert([{
        tenant_id: tenantId,
        challan_id: challan.id,
        customer_id: challan.customer_id || null,
        return_number: formatReturnNumber(number),
        return_date: returnDate,
        ...totals,
        restocked: restock,
        reason,
        created_by: user?.id || null,
      }])
      .select()
      .single()
    if (!error) { created = data; break }
    if (error.code !== '23505') {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return { error: 'Returns are not set up yet. Run database/add_challan_returns.sql first.' }
      }
      return { error: error.message }
    }
    number += 1
  }
  if (!created) return { error: 'Could not allocate a return number. Try again.' }

  const { error: itemsError } = await supabase
    .from('challan_return_items')
    .insert(returnItems.map(i => ({ ...i, tenant_id: tenantId, return_id: created.id })))
  if (itemsError) {
    await supabase.from('challan_returns').delete().eq('id', created.id).eq('tenant_id', tenantId)
    return { error: 'Failed to save return items: ' + itemsError.message }
  }

  if (restock) {
    const stockErr = await adjustStock(supabase, tenantId, returnItems, +1)
    if (stockErr) {
      revalidateReturnPaths(challan.id, challan.customer_id)
      return { success: true, data: created, warning: `Return saved, but stock was not updated: ${stockErr}. Adjust the stock by hand.` }
    }
  }

  revalidateReturnPaths(challan.id, challan.customer_id)
  return { success: true, data: created }
}

/** Delete a return (owner only). Takes restocked goods back out of stock. */
export async function deleteChallanReturn(returnId) {
  const featureOff = await featureOffError('challans')
  if (featureOff) return { error: featureOff }

  const denied = await permissionError('challans.returns_delete')
  if (denied) return { error: denied }

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { data: ret, error } = await supabase
    .from('challan_returns')
    .select(RETURN_SELECT)
    .eq('id', returnId)
    .eq('tenant_id', tenantId)
    .single()
  if (error || !ret) return { error: 'Return not found' }

  const creditNote = (await creditNotesOfReturns(supabase, tenantId, [ret.id]))[ret.id]
  if (creditNote) return { error: `This return is on credit note ${creditNote.note_number}. Cancel that credit note first.` }

  if (ret.restocked) {
    const stockErr = await adjustStock(supabase, tenantId, ret.challan_return_items || [], -1)
    if (stockErr) return { error: stockErr }
  }

  const { error: delError } = await supabase
    .from('challan_returns')
    .delete()
    .eq('id', returnId)
    .eq('tenant_id', tenantId)
  if (delError) {
    // Put the stock back the way it was
    if (ret.restocked) await adjustStock(supabase, tenantId, ret.challan_return_items || [], +1)
    return { error: delError.message }
  }

  revalidateReturnPaths(ret.challan_id, ret.customer_id)
  return { success: true }
}

// Add (+1) or remove (-1) returned quantities on their stock rows.
// Returns an error message, or null.
async function adjustStock(supabase, tenantId, items, sign) {
  const deltaById = new Map()
  for (const i of items) {
    if (!i.inventory_id) continue
    deltaById.set(i.inventory_id, (deltaById.get(i.inventory_id) || 0) + sign * (Number(i.quantity) || 0))
  }
  if (deltaById.size === 0) return null

  const { data: rows, error } = await supabase
    .from('inventory')
    .select('id, quantity')
    .eq('tenant_id', tenantId)
    .in('id', [...deltaById.keys()])
  if (error) return error.message

  const qtyById = new Map((rows || []).map(r => [r.id, Number(r.quantity) || 0]))
  const updates = []
  for (const [id, delta] of deltaById) {
    if (!qtyById.has(id)) continue // stock item was deleted
    const next = qtyById.get(id) + delta
    if (next < 0) {
      const item = items.find(i => i.inventory_id === id)
      return `Not enough stock of "${item?.description || 'item'}" left to undo this return`
    }
    updates.push({ id, quantity: next })
  }

  const results = await Promise.all(updates.map(u =>
    supabase.from('inventory').update({ quantity: u.quantity }).eq('id', u.id).eq('tenant_id', tenantId)
  ))
  const failed = results.find(r => r.error)
  return failed ? failed.error.message : null
}

/**
 * Returns for a customer's ledger. Optional date range (inclusive) and site
 * (through the challan's site).
 */
export async function getReturnsForCustomer(customerId, { rangeStart = null, rangeEnd = null, before = null, siteId = null } = {}) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return []

  let query = supabase
    .from('challan_returns')
    .select('id, return_number, return_date, total_amount, restocked, reason, challan_id, challan:challans(challan_number, site_id, tax_invoice_id), challan_return_items(description, quantity, amount)')
    .eq('tenant_id', tenantId)
    .eq('customer_id', customerId)
    .order('return_date', { ascending: false })

  if (rangeStart) query = query.gte('return_date', rangeStart)
  if (rangeEnd) query = query.lte('return_date', rangeEnd)
  if (before) query = query.lt('return_date', before)

  const { data, error } = await query
  if (error) {
    if (error.code !== '42P01' && error.code !== 'PGRST205') console.error('Error fetching customer returns:', error)
    return []
  }
  // Goods from an invoiced challan are not in the operations ledger
  const rows = (data || []).filter(r => !r.challan?.tax_invoice_id)
  return siteId ? rows.filter(r => r.challan?.site_id === siteId) : rows
}

/**
 * Check run before a challan edit is saved: the edited lines must still cover
 * everything already returned. Returns an error message, or null.
 */
export async function checkEditKeepsReturns(challanId, newItems) {
  const returns = await getReturnsForChallan(challanId)
  if (returns.length === 0) return null
  const lines = returnableLines(newItems, returns.flatMap(r => r.challan_return_items || []))
  const lineByKey = new Map(lines.map(l => [l.key, l]))
  for (const r of returns.flatMap(r => r.challan_return_items || [])) {
    const line = lineByKey.get(returnLineKey(r))
    if (!line || line.returned > line.delivered + 1e-9) {
      return `"${r.description}" has a return recorded against it. Keep at least the returned quantity on the challan, or delete the return first.`
    }
  }
  return null
}
