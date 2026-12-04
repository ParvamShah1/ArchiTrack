// Pending items (database/add_pending_items.sql): what a customer ordered
// that wasn't in stock when the challan was made. For businesses with
// Purchase orders on.
//
// Not a 'use server' file: helpers take the caller's (RLS) Supabase client and
// a tenant id the caller already resolved.

import { isFeatureEnabled } from '@/lib/features'
import { productKey, realItemName } from '@/lib/item-name-key'

export function isPendingItemsEnabled(tenant) {
  return isFeatureEnabled(tenant, 'purchase_orders') && isFeatureEnabled(tenant, 'inventory') && isFeatureEnabled(tenant, 'challans')
}

/**
 * Open pending lines that still have something to deliver, oldest first:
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
 * Save the short quantities of a new challan as pending lines.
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
