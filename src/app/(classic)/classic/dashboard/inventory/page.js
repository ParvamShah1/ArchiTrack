import Link from 'next/link'
import { Package, Tags, Gauge, AlertTriangle, ChevronRight, ClipboardList, TableProperties } from 'lucide-react'
import { getInventory } from '@/app/actions/inventory'
import { getProductTypes } from '@/app/actions/product-types'
import { getPermissions } from '@/lib/permission-guard'
import { getStockAlerts } from '@/app/actions/stock-levels'
import { autoFillPurchaseOrders } from '@/app/actions/purchase-orders'
import { getItemNameData } from '@/app/actions/item-names'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled, hasWholesaleFeature } from '@/lib/features'
import { productKey, realItemName } from '@/lib/item-name-key'
import InitializeInventoryButton from './initialize-inventory-button'
import InventorySearch from './inventory-search'

export default async function InventoryPage() {
  const [inventory, productTypes, perms, tenant] = await Promise.all([
    getInventory(),
    getProductTypes(),
    getPermissions(),
    getTenant(),
  ])
  const isViewer = !perms['inventory.edit']
  // Item names (wholesale feature): owner/manager manage them here by default
  const showItemNames = isFeatureEnabled(tenant, 'item_aliases') && perms['inventory.item_names']
  // Stock alerts (wholesale feature): owner/manager set levels and see the counts here by default
  const showStockAlerts = isFeatureEnabled(tenant, 'stock_alerts') && perms['inventory.stock_alerts']
  const showPurchaseOrders = isFeatureEnabled(tenant, 'purchase_orders') && perms['purchases.orders']
  if (showPurchaseOrders) await autoFillPurchaseOrders()
  // "Last purchased" in the master search: bill lines are tied to stock items only with purchase orders on
  const showLastPurchased = isFeatureEnabled(tenant, 'purchases') && isFeatureEnabled(tenant, 'purchase_orders') && perms['purchases.view']
  const alerts = showStockAlerts ? await getStockAlerts() : null
  const outCount = alerts?.out.length || 0
  const lowCount = alerts?.low.length || 0
  // Item names: the master search also finds an item by its other names (everyone)
  const otherNames = isFeatureEnabled(tenant, 'item_aliases') ? (await getItemNameData()).names : {}

  const hasNoInventory = inventory.length === 0

  // Count items per product type
  const countByType = {}
  for (const item of inventory) {
    countByType[item.product_type] = (countByType[item.product_type] || 0) + item.quantity
  }

  // Master search: one entry per product (company-grouped rows only, like the
  // product type pages), stock totalled over all warehouses.
  const slugByType = new Map(productTypes.map(t => [t.name, t.slug]))
  const searchMap = new Map()
  const warehouseNames = new Set()
  for (const item of inventory) {
    const slug = slugByType.get(item.product_type)
    if (!item.company_id || !slug) continue
    const k = productKey(item)
    let entry = searchMap.get(k)
    if (!entry) {
      entry = { key: k, name: realItemName(item), aliases: otherNames[k] || [], slug, companyId: item.company_id, total: 0, wh: {}, ids: [] }
      searchMap.set(k, entry)
    }
    entry.ids.push(item.id)
    const qty = Number(item.quantity) || 0
    entry.total += qty
    const whName = item.warehouse?.name || 'Main'
    warehouseNames.add(whName)
    if (qty) entry.wh[whName] = (entry.wh[whName] || 0) + qty
  }
  const searchItems = [...searchMap.values()].map(({ wh, ...e }) => ({ ...e, byWarehouse: Object.entries(wh) }))

  return (
    <div>
      <div className="mb-8">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Inventory Management</h1>
            <p className="text-neutral-600 dark:text-neutral-400 mt-1">Manage your product inventory by type</p>
          </div>

          <div className="flex flex-wrap gap-2">
            {/* Set up items: only useful with a wholesale feature on */}
            {perms['inventory.setup'] && hasWholesaleFeature(tenant) && productTypes.length > 0 && (
              <Link
                href="/dashboard/inventory/setup"
                className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl bg-brand text-brand-contrast font-medium hover:bg-brand-dark transition-colors"
              >
                <TableProperties size={18} /> Set up items
              </Link>
            )}
            {showPurchaseOrders && (
              <Link
                href="/dashboard/purchases/orders"
                className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 font-medium hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors"
              >
                <ClipboardList size={18} /> Purchase orders
              </Link>
            )}
            {showStockAlerts && (
              <Link
                href="/dashboard/inventory/stock-levels"
                className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 font-medium hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors"
              >
                <Gauge size={18} /> Stock levels
              </Link>
            )}
            {showItemNames && (
              <Link
                href="/dashboard/inventory/item-names"
                className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 font-medium hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors"
              >
                <Tags size={18} /> Item names
              </Link>
            )}
            {hasNoInventory && !isViewer && <InitializeInventoryButton />}
          </div>
        </div>
      </div>

      {showStockAlerts && (outCount > 0 || lowCount > 0) && (
        <Link
          href="/dashboard/inventory/stock-alerts"
          className="mb-6 flex items-center gap-3 px-4 sm:px-5 min-h-[56px] py-3 rounded-2xl border border-amber-200 dark:border-amber-500/20 bg-amber-50 dark:bg-amber-500/10 hover:bg-amber-100 dark:hover:bg-amber-500/15 transition-colors"
        >
          <AlertTriangle size={20} className="shrink-0 text-amber-600 dark:text-amber-400" />
          <span className="flex-1 text-sm sm:text-base text-neutral-900 dark:text-neutral-100">
            {outCount > 0 && <><b className="text-red-600 dark:text-red-400">{outCount}</b> out of stock</>}
            {outCount > 0 && lowCount > 0 && <span className="text-neutral-400"> · </span>}
            {lowCount > 0 && <><b className="text-amber-700 dark:text-amber-400">{lowCount}</b> low stock</>}
          </span>
          <ChevronRight size={20} className="shrink-0 text-neutral-400" />
        </Link>
      )}

      {searchItems.length > 0 && <InventorySearch items={searchItems} multiWarehouse={warehouseNames.size > 1} showLastPurchased={!!showLastPurchased} />}

      {productTypes.length === 0 ? (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-12 text-center">
          <p className="text-neutral-600 dark:text-neutral-400 text-lg">
            No product types configured. Go to Settings to add product types.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {productTypes.map((type) => (
            <Link
              key={type.id}
              href={`/dashboard/inventory/${type.slug}`}
              className="group bg-white dark:bg-[#1a1a1d] border-2 border-neutral-200 dark:border-white/5 rounded-2xl p-6 hover:border-brand hover:shadow-lg dark:hover:bg-white/[0.04] dark:hover:shadow-brand/10 hover:-translate-y-0.5 transition-all duration-200"
            >
              <div className="w-12 h-12 rounded-xl bg-brand/10 text-brand border-brand/20 flex items-center justify-center mb-4">
                <Package size={24} />
              </div>

              <h3 className="text-xl font-bold mb-2 text-neutral-900 dark:text-neutral-100">
                {type.name} Inventory
              </h3>

              <p className="text-neutral-600 dark:text-neutral-400 text-sm mb-4">
                Manage {type.name.toLowerCase()} stock by company
              </p>

              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold">{countByType[type.name] || 0}</span>
                <span className="text-neutral-500 dark:text-neutral-400 text-sm">total units</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
