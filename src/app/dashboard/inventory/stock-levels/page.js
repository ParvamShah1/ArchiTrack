import { redirect } from 'next/navigation'
import ScreenHeader from '@/components/ui/screen-header'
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
      <ScreenHeader back="/dashboard/inventory" backLabel="Back to stock" title="Stock levels" />
      <p className="muted mb-4 max-w-2xl">
        An item shows in Low stock when its total stock (all warehouses) falls to its level, and as
        out of stock at 0. Items without a level are never flagged.
      </p>

      <StockLevelsManager companies={companies} />
    </div>
  )
}
