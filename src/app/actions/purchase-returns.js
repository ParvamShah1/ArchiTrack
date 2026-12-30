'use server'

// Goods sent back to a supplier. A return takes the goods out of stock. It lowers
// the Creditors balance, unless the purchase is on a GST bill: then a debit note
// lowers the accounting balance.

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { featureOffError } from '@/lib/feature-guard'
import { permissionError } from '@/lib/permission-guard'
import { revalidatePath } from 'next/cache'
import { getPurchase } from './purchases'
import { purchaseReturnLines, purchaseReturnTotals } from '@/lib/purchase-returns'

const guard = async (permission) => (await featureOffError('purchases')) || (await permissionError(permission))

/**
 * Save a return. lines: [{ key, quantity }]. Values are worked out here again,
 * never taken from the browser.
 */
export async function createPurchaseReturn(purchaseId, { lines, return_date, reason, from_stock } = {}) {
  const denied = await guard('purchases.returns')
  if (denied) return { error: denied }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(return_date || ''))) return { error: 'Choose the return date' }

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const purchase = await getPurchase(purchaseId)
  if (!purchase) return { error: 'Purchase not found' }
  if (purchase.rates_pending && !purchase.purchase_bill) return { error: 'Enter the rates on this purchase first' }

  const byKey = new Map(purchaseReturnLines(purchase.items, purchase.returns).map(l => [l.key, l]))
  const items = []
  for (const asked of Array.isArray(lines) ? lines : []) {
    const quantity = Number(asked?.quantity) || 0
    if (quantity === 0) continue
    const line = byKey.get(asked.key)
    if (!line) return { error: 'The purchase has changed. Reload and try again.' }
    if (quantity < 0) return { error: `Enter a quantity above zero for "${line.description}"` }
    if (quantity > line.returnable + 1e-9) return { error: `Only ${line.returnable} of "${line.description}" can go back` }
    if (line.inventory_id && !Number.isInteger(quantity)) return { error: `Quantity must be a whole number for "${line.description}"` }
    items.push({
      inventory_id: line.inventory_id,
      description: line.description,
      quantity,
      rate: Math.round(line.rate * 10000) / 10000,
      amount: Math.round(line.rate * quantity * 100) / 100,
    })
  }
  if (items.length === 0) return { error: 'Enter a quantity for at least one item' }

  const { data, error } = await supabase.rpc('save_purchase_return', {
    p_tenant_id: tenantId,
    p_header: {
      purchase_id: purchase.id,
      return_date,
      reason: String(reason || '').trim().slice(0, 300) || null,
      from_stock: from_stock !== false,
      ...purchaseReturnTotals(purchase, items, purchase.returns),
    },
    p_items: items,
  })
  if (error) return { error: error.message }
  revalidatePath('/dashboard', 'layout')
  return { success: true, ...data }
}

/** Delete a return. Goods it took out of stock go back in. */
export async function deletePurchaseReturn(id) {
  const denied = await guard('purchases.returns_delete')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const { error } = await supabase.rpc('delete_purchase_return', { p_tenant_id: tenantId, p_id: id })
  if (error) return { error: error.message }
  revalidatePath('/dashboard', 'layout')
  return { success: true }
}
