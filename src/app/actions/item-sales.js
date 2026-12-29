'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { featureOffError } from '@/lib/feature-guard'
import { permissionError } from '@/lib/permission-guard'

const LIMIT = 15

/**
 * "Who did this item go to last": the most recent challan lines for a stock
 * product. `inventoryIds` are the product's inventory rows (one per warehouse).
 * Returns { data: [{ id, challanId, challanNumber, customer, date, quantity, rate }] } or { error }.
 */
export async function getItemLastSales(inventoryIds) {
  const featureOff = await featureOffError('inventory')
  if (featureOff) return { error: featureOff }
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const ids = [...new Set((Array.isArray(inventoryIds) ? inventoryIds : []).map(String).filter(Boolean))].slice(0, 50)
  if (!ids.length) return { data: [] }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('challan_items')
    .select('id, quantity, rate, created_at, challan:challans!inner(id, challan_number, customer_name, date)')
    .eq('tenant_id', tenantId)
    .in('inventory_id', ids)
    .order('created_at', { ascending: false })
    .limit(LIMIT)
  if (error) return { error: error.message }

  return {
    data: (data || []).map(r => ({
      id: r.id,
      challanId: r.challan.id,
      challanNumber: r.challan.challan_number,
      customer: r.challan.customer_name || '—',
      date: r.challan.date || r.created_at,
      quantity: Number(r.quantity) || 0,
      rate: r.rate == null ? null : Number(r.rate),
    })),
  }
}

/**
 * "Who did we buy this item from last": the most recent purchase bill lines
 * linked to a stock product (bills made by receiving goods or picked from
 * stock; free-text bill lines aren't tied to an item, so they can't show here).
 * Returns { data: [{ id, purchaseId, purchaseNumber, supplier, date, quantity, rate }] } or { error }.
 * `rate` is null while the bill's rates are still to be filled in.
 */
export async function getItemLastPurchases(inventoryIds) {
  const featureOff = (await featureOffError('inventory')) || (await featureOffError('purchases'))
  if (featureOff) return { error: featureOff }
  const denied = await permissionError('purchases.view')
  if (denied) return { error: denied }
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const ids = [...new Set((Array.isArray(inventoryIds) ? inventoryIds : []).map(String).filter(Boolean))].slice(0, 50)
  if (!ids.length) return { data: [] }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('purchase_items')
    .select('id, quantity, rate, created_at, purchase:purchases!inner(id, purchase_number, date, rates_pending, creditor:creditors(name))')
    .eq('tenant_id', tenantId)
    .in('inventory_id', ids)
    .order('purchase(date)', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(LIMIT)
  if (error) return { error: error.message }

  return {
    data: (data || []).map(r => {
      const rate = r.rate == null ? null : Number(r.rate)
      return {
        id: r.id,
        purchaseId: r.purchase.id,
        purchaseNumber: r.purchase.purchase_number || null,
        supplier: r.purchase.creditor?.name || '—',
        date: r.purchase.date || r.created_at,
        quantity: Number(r.quantity) || 0,
        rate: r.purchase.rates_pending && !rate ? null : rate,
      }
    }),
  }
}
