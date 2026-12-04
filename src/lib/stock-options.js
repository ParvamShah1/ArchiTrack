// Server-side helper (not a 'use server' file): one option per stock product
// for pickers on purchase bills and purchase orders. Each option points at the
// product's inventory row in the default warehouse (where received goods go).

import { productKey, realItemName } from '@/lib/item-name-key'

/**
 * [{ inventoryId, key, name, productType, companyId, stock }] sorted by name.
 * `stock` is the total over all warehouses.
 */
export async function loadStockOptions(supabase, tenantId) {
  const { data: whs } = await supabase
    .from('warehouses')
    .select('id, is_default, sort_order, created_at')
    .eq('tenant_id', tenantId)
    .order('is_default', { ascending: false })
    .order('sort_order')
    .order('created_at')
  const defaultWh = whs?.[0]?.id || null

  const byKey = new Map()
  const PAGE = 1000
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('inventory')
      .select('id, product_type, company_id, grade, measurement, thickness, quantity, warehouse_id, created_at, company:companies(name, show_name_on_items)')
      .eq('tenant_id', tenantId)
      .order('created_at')
      .order('id')
      .range(from, from + PAGE - 1)
    if (error) break
    for (const r of data || []) {
      const k = productKey(r)
      const inDefault = !r.warehouse_id || r.warehouse_id === defaultWh
      const cur = byKey.get(k)
      if (!cur) {
        byKey.set(k, { inventoryId: r.id, key: k, name: realItemName(r), productType: r.product_type, companyId: r.company_id || null, stock: Number(r.quantity) || 0, inDefault })
      } else {
        cur.stock += Number(r.quantity) || 0
        if (inDefault && !cur.inDefault) { cur.inventoryId = r.id; cur.inDefault = true }
      }
    }
    if (!data || data.length < PAGE) break
  }
  return [...byKey.values()]
    .map(o => ({ inventoryId: o.inventoryId, key: o.key, name: o.name, productType: o.productType, companyId: o.companyId, stock: o.stock }))
    .sort((a, b) => a.name.localeCompare(b.name))
}
