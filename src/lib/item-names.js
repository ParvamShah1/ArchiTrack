// Item names (optional feature 'item_aliases', switched on by the super admin).
// Server-only helpers — not a 'use server' file, so nothing here is callable
// from the browser. Helpers take the caller's (RLS) client and resolved tenant.

import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import { cleanItemName, realItemName, sameName } from '@/lib/item-name-key'

export async function isItemNamesEnabled() {
  return isFeatureEnabled(await getTenant(), 'item_aliases')
}

/** item_names row for a product, from one of its inventory rows. */
export function itemNameRow(tenantId, inv, name) {
  return {
    tenant_id: tenantId,
    product_type: inv.product_type,
    company_id: inv.company_id || null,
    grade: inv.grade || null,
    measurement: inv.measurement || null,
    thickness: inv.thickness || null,
    name,
  }
}

/**
 * Save names typed on challan/quotation stock lines so they're suggested next
 * time. Skips the real item name, multi-line or over-long text, and names the
 * product already has. Never throws: a name that can't be saved must not stop
 * the challan from saving.
 */
export async function learnItemNames(supabase, tenantId, lines) {
  try {
    if (!(await isItemNamesEnabled())) return
    const stockLines = (lines || []).filter(l => l?.inventory_id && cleanItemName(l.description))
    if (stockLines.length === 0) return

    const ids = [...new Set(stockLines.map(l => l.inventory_id))]
    const { data: inventory } = await supabase
      .from('inventory')
      .select('id, product_type, company_id, grade, measurement, thickness, company:companies(name, show_name_on_items)')
      .eq('tenant_id', tenantId)
      .in('id', ids)
    const byId = new Map((inventory || []).map(i => [i.id, i]))

    const rows = []
    const seen = new Set()
    for (const line of stockLines) {
      const inv = byId.get(line.inventory_id)
      if (!inv) continue
      const name = cleanItemName(line.description)
      if (sameName(name, realItemName(inv))) continue
      const dedupe = `${line.inventory_id}|${name.toLowerCase()}`
      if (seen.has(dedupe)) continue
      seen.add(dedupe)
      rows.push(itemNameRow(tenantId, inv, name))
    }
    if (rows.length === 0) return

    const { error } = await supabase
      .from('item_names')
      .upsert(rows, { onConflict: 'tenant_id,product_key,name_key', ignoreDuplicates: true })
    if (error) console.error('Saving item names failed:', error.message)
  } catch (e) {
    console.error('Saving item names failed:', e)
  }
}
