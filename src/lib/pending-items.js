// Pending items: what a customer ordered that wasn't in stock. For businesses
// with Purchase orders on. Two kinds:
//
// 1. On a challan (database/add_billed_pending_items.sql): the challan line
//    bills the full order in `quantity`, and `pending_quantity` is how much of
//    it hasn't left yet. Delivering lowers pending_quantity and the stock; it
//    never bills again.
// 2. Added by hand, or kept before (1) existed (`pending_items` table,
//    database/add_pending_items.sql): not billed yet. Delivered by making a
//    challan for it, which bills it.
//
// Not a 'use server' file: helpers take the caller's (RLS) Supabase client and
// a tenant id the caller already resolved.

import { isFeatureEnabled } from '@/lib/features'
import { productKey, realItemName } from '@/lib/item-name-key'

export function isPendingItemsEnabled(tenant) {
  return isFeatureEnabled(tenant, 'purchase_orders') && isFeatureEnabled(tenant, 'inventory') && isFeatureEnabled(tenant, 'challans')
}

const num = (n) => Number(n) || 0

/** How much of a challan line has left the stock. */
export function deliveredQty(line) {
  return Math.max(0, num(line.quantity) - num(line.pending_quantity))
}

/**
 * The lines a printed challan shows. Without prices it lists only what was
 * delivered. Once a pending line has an amount, the bill covers the full order,
 * so every line stays with its ordered / delivered / pending note (`full`). The
 * same when nothing is delivered yet, as the paper would be empty.
 */
export function printedLines(lines) {
  const all = lines || []
  const waiting = all.filter(l => num(l.pending_quantity) > 0)
  const delivered = all.filter(l => num(l.pending_quantity) <= 0 || deliveredQty(l) > 0)
  const full = waiting.some(l => num(l.amount) > 0) || delivered.length === 0
  if (full || !waiting.length) return { full, lines: all }
  return { full, lines: delivered.map(l => ({ ...l, quantity: deliveredQty(l), pending_quantity: 0 })) }
}

/**
 * Posted challan lines: keep pending_quantity between 0 and the quantity, and
 * only on stock lines of a business with pending items. Mutates `items`.
 */
export function cleanPendingQuantities(items, allowed) {
  for (const i of items) {
    // A line that delivers a kind-2 pending item is itself the delivery
    const can = allowed && i.inventory_id && !i.pending_item_id
    i.pending_quantity = can ? Math.min(Math.max(num(i.pending_quantity), 0), Math.max(num(i.quantity), 0)) : 0
  }
  return items
}

/** What an edit form saw as pending, to notice a delivery made in the meantime. */
export function pendingFingerprint(lines) {
  return (lines || []).map(l => `${l.id}:${num(l.pending_quantity)}`).sort().join(',')
}

/** inventory id → how much of it these lines take out of stock (lines taking nothing are left out). */
export function stockTaken(items) {
  const byId = new Map()
  for (const i of items || []) {
    const qty = deliveredQty(i)
    if (i.inventory_id && qty > 0) byId.set(i.inventory_id, (byId.get(i.inventory_id) || 0) + qty)
  }
  return byId
}

/**
 * Before saving a challan: is there stock for what goes out now? `held` is
 * what this challan already took (when editing). Returns an error or null.
 */
export async function stockShortError(supabase, tenantId, items, held = new Map()) {
  const taken = stockTaken(items)
  if (!taken.size) return null
  const { data, error } = await supabase.from('inventory').select('id, quantity').eq('tenant_id', tenantId).in('id', [...taken.keys()])
  if (error) return error.message
  const stock = new Map((data || []).map(r => [r.id, num(r.quantity)]))
  for (const [id, qty] of taken) {
    const free = (stock.get(id) || 0) + (held.get(id) || 0)
    if (qty > free) {
      const line = items.find(i => i.inventory_id === id)
      return `Only ${free} of ${line?.description || 'this item'} in stock now. Put the rest in Pending.`
    }
  }
  return null
}

// ── Challan form lines ({ quantity, pending, maxQuantity, keepOut }) ─────────

/** Stock a form line can take: the item's stock less what the challan's other lines of it take. */
export function lineStock(items, line) {
  const others = items.reduce(
    (s, i) => (i.id !== line.id && i.inventory_id === line.inventory_id ? s + num(i.quantity) - num(i.pending) : s), 0)
  return Math.max(0, num(line.maxQuantity) - others)
}

/**
 * Pending for a form line after its quantity changed: whatever the stock can't
 * cover. `keepOut` (set once some of the line is pending on purpose) holds the
 * quantity going out where it is.
 */
export function autoPending(items, line) {
  if (!line.inventory_id || line.pending_item_id) return 0
  return Math.max(0, num(line.quantity) - Math.min(line.keepOut ?? Infinity, lineStock(items, line)))
}

/** Before submitting: an item going out in more than its stock, across the challan's lines. Message or null. */
export function formStockError(items) {
  for (const line of items) {
    if (!line.inventory_id) continue
    const free = lineStock(items, line)
    if (num(line.quantity) - num(line.pending) > free) {
      return line.pending_item_id
        ? `Insufficient stock for ${line.description}. Available: ${free}`
        : `Only ${free} of ${line.description} in stock. Put the rest in Pending.`
    }
  }
  return null
}

/**
 * Challan lines with goods still to deliver, oldest challan first, in the same
 * shape as loadOpenPending plus { billed: true, inventoryId, stock }. `stock`
 * is the stock row the line is billed from.
 */
export async function loadBilledPending(supabase, tenantId, { customerId = null, challanId = null } = {}) {
  let query = supabase
    .from('challan_items')
    .select(`
      id, description, quantity, pending_quantity, inventory_id,
      challan:challans!inner(id, challan_number, date, created_at, customer_id, customer_name, phone),
      inventory:inventory(product_type, company_id, grade, measurement, thickness, quantity)
    `)
    .eq('tenant_id', tenantId)
    .gt('pending_quantity', 0)
    .limit(2000)
  if (customerId) query = query.eq('challan.customer_id', customerId)
  if (challanId) query = query.eq('challan_id', challanId)

  const { data, error } = await query
  if (error) {
    console.error('Error fetching pending challan lines:', error)
    return []
  }
  return (data || [])
    .map(r => ({
      id: r.id,
      billed: true,
      customerId: r.challan.customer_id,
      customerName: r.challan.customer_name || 'Customer',
      customerPhone: r.challan.phone || '',
      challanId: r.challan.id,
      challanNumber: r.challan.challan_number,
      inventoryId: r.inventory_id,
      productKey: r.inventory ? productKey(r.inventory) : null,
      description: r.description,
      quantity: num(r.quantity),
      delivered: deliveredQty(r),
      remaining: num(r.pending_quantity),
      stock: r.inventory ? num(r.inventory.quantity) : null,
      createdAt: r.challan.created_at,
    }))
    .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''))
}

/**
 * Open kind-2 pending lines that still have something to deliver, oldest first:
 * [{ id, customerId, customerName, customerPhone, challanId, challanNumber,
 *    productKey, description, quantity, delivered, remaining, createdAt }].
 * What's delivered is the sum of the challan lines made from the pending line.
 */
export async function loadOpenPending(supabase, tenantId, { customerId = null, ids = null } = {}) {
  let query = supabase
    .from('pending_items')
    .select(`
      id, customer_id, challan_id, product_key, description, quantity, created_at,
      customer:customers!pending_items_customer_id_fkey(id, name, phone),
      challan:challans!pending_items_challan_id_fkey(id, challan_number),
      deliveries:challan_items!challan_items_pending_item_id_fkey(quantity)
    `)
    .eq('tenant_id', tenantId)
    .eq('status', 'open')
    .order('created_at')
    .limit(2000)
  if (customerId) query = query.eq('customer_id', customerId)
  if (ids?.length) query = query.in('id', ids)

  const { data, error } = await query
  if (error) {
    console.error('Error fetching pending items:', error)
    return []
  }
  return (data || [])
    .map(r => {
      const quantity = Number(r.quantity) || 0
      const delivered = (r.deliveries || []).reduce((s, d) => s + (Number(d.quantity) || 0), 0)
      return {
        id: r.id,
        customerId: r.customer_id,
        customerName: r.customer?.name || 'Customer',
        customerPhone: r.customer?.phone || '',
        challanId: r.challan?.id || null,
        challanNumber: r.challan?.challan_number || null,
        productKey: r.product_key,
        description: r.description,
        quantity,
        delivered,
        remaining: Math.max(0, quantity - delivered),
        createdAt: r.created_at,
      }
    })
    .filter(r => r.remaining > 0)
}

/** Posted challan lines: drop pending_item_id values that aren't this tenant's. Mutates and returns `items`. */
export async function checkPendingLinks(supabase, tenantId, items) {
  const ids = [...new Set(items.map(i => i.pending_item_id).filter(Boolean))]
  if (!ids.length) return items
  const { data } = await supabase.from('pending_items').select('id').eq('tenant_id', tenantId).in('id', ids)
  const ok = new Set((data || []).map(r => r.id))
  for (const i of items) if (i.pending_item_id && !ok.has(i.pending_item_id)) i.pending_item_id = null
  return items
}

/**
 * Save pending lines that aren't billed yet.
 * `lines`: [{ inventory_id, quantity }] (quantity = what's still owed).
 * Returns an error message or null.
 */
export async function recordPending(supabase, tenantId, { customerId, challanId = null, lines }) {
  const wanted = (lines || [])
    .map(l => ({ inventory_id: l.inventory_id, quantity: Number(l.quantity) }))
    .filter(l => l.inventory_id && Number.isFinite(l.quantity) && l.quantity > 0 && l.quantity <= 1000000)
  if (!wanted.length) return null
  if (!customerId) return 'Pick a customer to keep items pending'

  const { data: inv, error } = await supabase
    .from('inventory')
    .select('id, product_type, company_id, grade, measurement, thickness, company:companies(name, show_name_on_items)')
    .eq('tenant_id', tenantId)
    .in('id', [...new Set(wanted.map(l => l.inventory_id))])
  if (error) return error.message
  const byId = new Map((inv || []).map(r => [r.id, r]))

  const rows = []
  for (const l of wanted) {
    const r = byId.get(l.inventory_id)
    if (!r) continue
    rows.push({
      tenant_id: tenantId,
      customer_id: customerId,
      challan_id: challanId,
      inventory_id: r.id,
      product_key: productKey(r),
      description: realItemName(r),
      quantity: l.quantity,
    })
  }
  if (!rows.length) return null
  const { error: insErr } = await supabase.from('pending_items').insert(rows)
  return insErr ? insErr.message : null
}
