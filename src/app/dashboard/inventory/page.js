import Link from 'next/link'
import { Package, Tags } from 'lucide-react'
import { getInventory } from '@/app/actions/inventory'
import { getProductTypes } from '@/app/actions/product-types'
import { getUserRole } from '@/app/actions/auth'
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
  const showItemNames = isFeatureEnabled(tenant, 'item_aliases') && (userRole === 'owner' || userRole === 'manager')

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
