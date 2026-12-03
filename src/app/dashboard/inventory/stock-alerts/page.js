import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, Gauge } from 'lucide-react'
import { getUserRole } from '@/app/actions/auth'
import { getStockAlerts } from '@/app/actions/stock-levels'
import { autoFillPurchaseOrders } from '@/app/actions/purchase-orders'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import StockAlertsList from './stock-alerts-list'

// Inventory → Stock alerts (wholesale feature 'stock_alerts'): every tracked
// item that is out of stock or at or below its level. Owner/manager only.
export default async function StockAlertsPage({ searchParams }) {
  const [tenant, role, params] = await Promise.all([getTenant(), getUserRole(), searchParams])
  if (!isFeatureEnabled(tenant, 'stock_alerts') || !isFeatureEnabled(tenant, 'inventory')) redirect('/dashboard/inventory')
  if (role !== 'owner' && role !== 'manager') redirect('/dashboard/inventory')

  const purchaseOrdersOn = isFeatureEnabled(tenant, 'purchase_orders')
  if (purchaseOrdersOn) await autoFillPurchaseOrders()
  const alerts = (await getStockAlerts()) || { out: [], low: [] }
  const tab = params?.tab === 'low' ? 'low' : params?.tab === 'out' ? 'out' : (alerts.out.length || !alerts.low.length ? 'out' : 'low')

  return (
    <div>
      <div className="mb-6">
        <Link
          href="/dashboard/inventory"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white mb-4 transition-colors"
        >
          <ArrowLeft size={20} /> Inventory
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Stock alerts</h1>
            <p className="text-neutral-600 dark:text-neutral-400 mt-1 max-w-2xl">
              Items with a low-stock level that are out of stock or at or below it. Stock is the total of all warehouses.
            </p>
          </div>
          <Link
            href="/dashboard/inventory/stock-levels"
            className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 font-medium hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors whitespace-nowrap"
          >
            <Gauge size={18} /> Stock levels
          </Link>
        </div>
      </div>

      {alerts.error && <p className="mb-4 text-sm text-red-600 dark:text-red-400">{alerts.error}</p>}
      <StockAlertsList out={alerts.out} low={alerts.low} initialTab={tab} purchaseOrdersOn={purchaseOrdersOn} />
    </div>
  )
}
