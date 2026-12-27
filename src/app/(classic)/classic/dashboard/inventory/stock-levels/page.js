import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { can } from '@/lib/permission-guard'
import { getStockLevelCompanies } from '@/app/actions/stock-levels'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import StockLevelsManager from './stock-levels-manager'

// Inventory → Stock levels (wholesale feature 'stock_alerts'): the low-stock
// level of each item. Owner/manager only.
export default async function StockLevelsPage() {
  const [tenant, allowed] = await Promise.all([getTenant(), can('inventory.stock_alerts')])
  if (!isFeatureEnabled(tenant, 'stock_alerts') || !isFeatureEnabled(tenant, 'inventory')) redirect('/dashboard/inventory')
  if (!allowed) redirect('/dashboard/inventory')

  const companies = await getStockLevelCompanies()

  return (
    <div>
      <div className="mb-6">
        <Link
          href="/dashboard/inventory"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white mb-4 transition-colors"
        >
          <ArrowLeft size={20} /> Inventory
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Stock levels</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1 max-w-2xl">
          Set a low-stock level for the items you keep in stock. An item shows as <b>Low stock</b> when
          its total stock (all warehouses) is at or below the level, and <b>Out of stock</b> at 0. Items
          without a level are never flagged.
        </p>
      </div>

      <StockLevelsManager companies={companies} />
    </div>
  )
}
