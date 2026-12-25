import Link from 'next/link'
import { redirect } from 'next/navigation'
import { can } from '@/lib/permission-guard'
import { getStockAlerts } from '@/app/actions/stock-levels'
import { autoFillPurchaseOrders } from '@/app/actions/purchase-orders'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import StockAlertsList from './stock-alerts-list'
import ScreenHeader from '@/components/ui/screen-header'

// Inventory → Stock alerts (wholesale feature 'stock_alerts'): every tracked
// item that is out of stock or at or below its level. Owner/manager only.
export default async function StockAlertsPage({ searchParams }) {
  const [tenant, allowed, params] = await Promise.all([getTenant(), can('inventory.stock_alerts'), searchParams])
  if (!isFeatureEnabled(tenant, 'stock_alerts') || !isFeatureEnabled(tenant, 'inventory')) redirect('/dashboard/inventory')
  if (!allowed) redirect('/dashboard/inventory')

  const purchaseOrdersOn = isFeatureEnabled(tenant, 'purchase_orders')
  if (purchaseOrdersOn) await autoFillPurchaseOrders()
  const alerts = (await getStockAlerts()) || { out: [], low: [] }
  const tab = params?.tab === 'low' ? 'low' : params?.tab === 'out' ? 'out' : (alerts.out.length || !alerts.low.length ? 'out' : 'low')

  return (
    <div>
      <ScreenHeader back="/dashboard/inventory" backLabel="Back to stock" title="Low stock">
        <Link href="/dashboard/inventory/stock-levels" className="btn btn-secondary btn-sm">Stock levels</Link>
      </ScreenHeader>
      <p className="muted mb-4 max-w-2xl">
        Items at or below their low-stock level. Stock is the total of all warehouses.
      </p>

      {alerts.error && <p className="status-bad mb-4">{alerts.error}</p>}
      <StockAlertsList out={alerts.out} low={alerts.low} initialTab={tab} purchaseOrdersOn={purchaseOrdersOn} />
    </div>
  )
}
