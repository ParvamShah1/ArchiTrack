import { redirect } from 'next/navigation'
import { can } from '@/lib/permission-guard'
import { getStockAlerts } from '@/app/actions/stock-levels'
import { autoFillPurchaseOrders, getPendingDeliveries } from '@/app/actions/purchase-orders'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import StockAlertsList from './stock-alerts-list'
import ScreenHeader from '@/components/ui/screen-header'

// Inventory → Stock alerts (wholesale feature 'stock_alerts'): every tracked
// item that is out of stock or at or below its level. Owner/manager only.
export default async function StockAlertsPage({ searchParams }) {
  const [tenant, allowed, canOrder, params] = await Promise.all([getTenant(), can('inventory.stock_alerts'), can('purchases.orders'), searchParams])
  if (!isFeatureEnabled(tenant, 'stock_alerts') || !isFeatureEnabled(tenant, 'inventory')) redirect('/dashboard/inventory')
  if (!allowed) redirect('/dashboard/inventory')

  const purchaseOrdersOn = isFeatureEnabled(tenant, 'purchase_orders')
  if (purchaseOrdersOn) await autoFillPurchaseOrders()
  const showPurchaseOrders = purchaseOrdersOn && canOrder
  const [found, coming] = await Promise.all([getStockAlerts(), showPurchaseOrders ? getPendingDeliveries() : null])
  const alerts = found || { out: [], low: [] }

  return (
    <div>
      {/* On a computer it is a top tab, so no back arrow */}
      <div className="md:[&_header>a]:hidden">
        <ScreenHeader search back="/dashboard/inventory" backLabel="Back to stock" title="Low stock" />
      </div>
      <p className="muted mb-4 max-w-2xl hidden md:block">
        Items at or below their low-stock level. Stock is the total of all warehouses.
      </p>

      {alerts.error && <p className="status-bad mb-4">{alerts.error}</p>}
      <StockAlertsList out={alerts.out} low={alerts.low} coming={coming} lowFirst={params?.tab === 'low'} purchaseOrdersOn={purchaseOrdersOn} showPurchaseOrders={showPurchaseOrders} />
    </div>
  )
}
