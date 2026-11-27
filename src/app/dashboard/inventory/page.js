import Link from 'next/link'
import { Package, Tags, Gauge, AlertTriangle, ChevronRight, ClipboardList } from 'lucide-react'
import { getInventory } from '@/app/actions/inventory'
import { getProductTypes } from '@/app/actions/product-types'
import { getUserRole } from '@/app/actions/auth'
import { getStockAlerts } from '@/app/actions/stock-levels'
import { autoFillPurchaseOrders } from '@/app/actions/purchase-orders'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import InitializeInventoryButton from './initialize-inventory-button'

export default async function InventoryPage() {
  const [inventory, productTypes, userRole, tenant] = await Promise.all([
    getInventory(),
    getProductTypes(),
    getUserRole(),
    getTenant(),
  ])
  const isViewer = userRole === 'viewer'
  // Item names (wholesale feature): owner/manager manage them here
  const canManage = userRole === 'owner' || userRole === 'manager'
  const showItemNames = isFeatureEnabled(tenant, 'item_aliases') && canManage
  // Stock alerts (wholesale feature): owner/manager set levels and see the counts here
  const showStockAlerts = isFeatureEnabled(tenant, 'stock_alerts') && canManage
  const showPurchaseOrders = isFeatureEnabled(tenant, 'purchase_orders') && canManage
  if (showPurchaseOrders) await autoFillPurchaseOrders()
  const alerts = showStockAlerts ? await getStockAlerts() : null
  const outCount = alerts?.out.length || 0
  const lowCount = alerts?.low.length || 0

  const hasNoInventory = inventory.length === 0

  // Count items per product type
  const countByType = {}
  for (const item of inventory) {
    countByType[item.product_type] = (countByType[item.product_type] || 0) + item.quantity
  }

  return (
    <div>
      <div className="mb-8">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Inventory Management</h1>
            <p className="text-neutral-600 dark:text-neutral-400 mt-1">Manage your product inventory by type</p>
          </div>

          <div className="flex flex-wrap gap-2">
            {showPurchaseOrders && (
              <Link
                href="/dashboard/inventory/purchase-orders"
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
