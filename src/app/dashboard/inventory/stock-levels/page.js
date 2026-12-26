import { redirect } from 'next/navigation'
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

  return <StockLevelsManager companies={companies} />
}
