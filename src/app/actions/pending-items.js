'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenant, getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { getUserRole } from './auth'
import { getPermissions } from '@/lib/permission-guard'
import { isFeatureEnabled } from '@/lib/features'
import { isPendingItemsEnabled, loadBilledPending, loadOpenPending, recordPending } from '@/lib/pending-items'
import { loadStockOptions } from '@/lib/stock-options'
import { getOpenPOStatus, addPOItem } from './purchase-orders'

// Pending items: what customers ordered that wasn't in stock (see
// lib/pending-items.js). Shown for businesses with Purchase orders on.

async function context() {
  const tenant = await getTenant()
  if (!isPendingItemsEnabled(tenant)) return { error: 'Pending items are not enabled for your business' }
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  return { supabase: await createClient(), tenantId, tenant, role: await getUserRole(), can: await getPermissions() }
}

const canOrder = (ctx) => ctx.can['purchases.orders'] && isFeatureEnabled(ctx.tenant, 'purchase_orders')

function revalidate() {
  revalidatePath('/dashboard/challans', 'layout')
  revalidatePath('/dashboard/customers', 'layout')
}

/** How many pending lines are open (for the buttons that link to the list). */
export async function getPendingCount(customerId = null) {
  const ctx = await context()
  if (ctx.error) return 0
  const [billed, open] = await Promise.all([
    loadBilledPending(ctx.supabase, ctx.tenantId, { customerId }),
    loadOpenPending(ctx.supabase, ctx.tenantId, { customerId }),
  ])
  return billed.length + open.length
}

/**
 * Everything pending, with the product's current stock and open-PO status:
 * goods billed on a challan (`billed: true`) and lines not billed yet.
 * { items: [{ …line, stock, po }], canOrder }
 */
export async function getPendingItems({ customerId = null } = {}) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error, items: [], canOrder: false }
  const [billed, open] = await Promise.all([
    loadBilledPending(ctx.supabase, ctx.tenantId, { customerId }),
    loadOpenPending(ctx.supabase, ctx.tenantId, { customerId }),
  ])
  const lines = [...billed, ...open]
  if (!lines.length) return { items: [], canOrder: canOrder(ctx) }

  const keys = [...new Set(lines.map(l => l.productKey).filter(Boolean))]
  const [options, po] = await Promise.all([
    // Billed lines come with their stock; only the others need the lookup
    open.length ? loadStockOptions(ctx.supabase, ctx.tenantId) : [],
    canOrder(ctx) ? getOpenPOStatus(keys) : {},
  ])
  const stockByKey = new Map(options.map(o => [o.key, o.stock]))
  return {
    items: lines.map(l => ({ ...l, stock: l.billed ? l.stock : stockByKey.get(l.productKey) ?? null, po: po[l.productKey] || null })),
    canOrder: canOrder(ctx),
  }
}

/** One challan's goods still to deliver, for the challan page. */
export async function getChallanPending(challanId) {
  const ctx = await context()
  if (ctx.error) return []
  return loadBilledPending(ctx.supabase, ctx.tenantId, { challanId })
}

/**
 * Deliver `quantity` of a challan line's pending goods: they leave the stock
 * and stop being pending. The challan already billed them, so nothing is
 * billed here.
 */
export async function deliverPending(challanItemId, quantity) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  if (!ctx.can['challans.pending']) return { error: "You don't have access to deliver pending items" }
  const qty = Number(quantity)
  if (!Number.isFinite(qty) || qty <= 0) return { error: 'Enter a quantity above 0' }
  const { supabase, tenantId } = ctx

  const { data: line } = await supabase
    .from('challan_items')
    .select('id, description, pending_quantity, inventory_id, challan_id, inventory:inventory(quantity)')
    .eq('tenant_id', tenantId)
    .eq('id', challanItemId)
    .maybeSingle()
  if (!line) return { error: 'This challan was changed. Reload and try again.' }
  const pending = Number(line.pending_quantity) || 0
  if (qty > pending) return { error: pending > 0 ? `Only ${pending} still pending` : 'Already delivered' }
  if (!line.inventory) return { error: 'This item was removed from Inventory. Edit the challan instead.' }
  const inStock = Number(line.inventory.quantity) || 0
  if (qty > inStock) return { error: `Only ${inStock} of ${line.description} in stock` }

  // Each update only goes through if the number is still what we just read, so
  // two people delivering at once can't take the goods out twice.
  const { data: claimed, error: claimError } = await supabase
    .from('challan_items')
    .update({ pending_quantity: pending - qty })
    .eq('tenant_id', tenantId).eq('id', line.id).eq('pending_quantity', pending)
    .select('id')
  if (claimError) return { error: claimError.message }
  if (!claimed?.length) return { error: 'This line was just changed by someone else. Reload and try again.' }

  const { data: taken, error: stockError } = await supabase
    .from('inventory')
    .update({ quantity: inStock - qty })
    .eq('tenant_id', tenantId).eq('id', line.inventory_id).eq('quantity', inStock)
    .select('id')
  if (stockError || !taken?.length) {
    await supabase.from('challan_items')
      .update({ pending_quantity: pending })
      .eq('tenant_id', tenantId).eq('id', line.id).eq('pending_quantity', pending - qty)
    return { error: stockError?.message || 'The stock just changed. Try again.' }
  }

  revalidate()
  revalidatePath('/dashboard/inventory', 'layout')
  return { success: true }
}

/** Add a pending line by hand (e.g. the item is fully out of stock, so no challan was made). */
export async function createPendingItem({ customerId, inventoryId, quantity } = {}) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  if (!ctx.can['challans.pending']) return { error: "You don't have access to add pending items" }
  const qty = Number(quantity)
  if (!customerId) return { error: 'Pick a customer' }
  if (!inventoryId) return { error: 'Pick an item' }
  if (!Number.isFinite(qty) || qty <= 0) return { error: 'Enter a quantity above 0' }

  const { data: customer } = await ctx.supabase.from('customers').select('id').eq('tenant_id', ctx.tenantId).eq('id', customerId).maybeSingle()
  if (!customer) return { error: 'Customer not found' }

  const error = await recordPending(ctx.supabase, ctx.tenantId, { customerId, lines: [{ inventory_id: inventoryId, quantity: qty }] })
  if (error) return { error }
  revalidate()
  return { success: true }
}

/** The customer no longer wants it. */
export async function cancelPendingItem(id) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  if (!ctx.can['challans.pending']) return { error: "You don't have access to change pending items" }
  const { error } = await ctx.supabase
    .from('pending_items')
    .update({ status: 'cancelled', closed_at: new Date().toISOString() })
    .eq('tenant_id', ctx.tenantId)
    .eq('id', id)
    .eq('status', 'open')
  if (error) return { error: error.message }
  revalidate()
  return { success: true }
}

/**
 * Put pending quantities on their suppliers' draft purchase orders: one
 * product (`productKey`) or everything pending. A product already on a sent
 * PO is left alone; in a draft, the quantity is raised to cover what's pending.
 */
export async function addPendingToPO(productKey = null) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  if (!canOrder(ctx)) return { error: "You don't have access to make purchase orders" }

  const lines = (await Promise.all([
    loadBilledPending(ctx.supabase, ctx.tenantId),
    loadOpenPending(ctx.supabase, ctx.tenantId),
  ])).flat()
  const need = new Map()
  for (const l of lines) {
    if (!l.productKey || (productKey && l.productKey !== productKey)) continue
    need.set(l.productKey, (need.get(l.productKey) || 0) + l.remaining)
  }
  if (!need.size) return { error: 'Nothing pending to order' }

  const [options, po] = await Promise.all([
    loadStockOptions(ctx.supabase, ctx.tenantId),
    getOpenPOStatus([...need.keys()]),
  ])
  const byKey = new Map(options.map(o => [o.key, o]))

  let added = 0
  let skipped = 0
  for (const [key, qty] of need) {
    const opt = byKey.get(key)
    const open = po[key]
    if (!opt || (open && open.status !== 'draft')) { skipped++; continue }
    const quantity = Math.ceil(Math.max(qty, open?.quantity || 0) * 100) / 100
    if (open && open.quantity >= quantity) { skipped++; continue }
    const r = await addPOItem(opt.inventoryId, String(quantity))
    if (r.error) return { error: r.error, added }
    added++
  }
  revalidate()
  return { success: true, added, skipped }
}
