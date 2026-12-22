import { redirect } from 'next/navigation'
import { getUserRole } from '@/app/actions/auth'
import { can } from '@/lib/permission-guard'
import { autoFillPurchaseOrders, getPurchaseOrders, getPOCreditors } from '@/app/actions/purchase-orders'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import PurchasesTabs from '../purchases-tabs'
import POList from './po-list'

// Purchases → Purchase orders (wholesale feature 'purchase_orders'). Owner/manager only.
export default async function PurchaseOrdersPage({ searchParams }) {
  const [tenant, role, params] = await Promise.all([getTenant(), getUserRole(), searchParams])
  if (!isFeatureEnabled(tenant, 'purchase_orders') || !isFeatureEnabled(tenant, 'inventory')) redirect('/dashboard/purchases')
  if (!(await can('purchases.orders'))) redirect('/dashboard/purchases')

  const tab = ['drafts', 'sent', 'done'].includes(params?.tab) ? params.tab : 'drafts'
  await autoFillPurchaseOrders()
  const [{ orders, counts, error }, creditors] = await Promise.all([getPurchaseOrders(tab), getPOCreditors()])

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Purchases</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1 max-w-2xl">
          One PO per supplier. Tick the items, set the quantities and send it on WhatsApp. When goods arrive,
          tap <b>Receive goods</b> — it records the purchase bill and adds the stock.
        </p>
      </div>
      <PurchasesTabs active="orders" />

      {error && <p className="mb-4 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <POList
        tab={tab}
        orders={orders}
        counts={counts}
        creditors={creditors}
        isOwner={role === 'owner'}
        autoCreate={tenant?.po_auto_create === true}
        stockAlertsOn={isFeatureEnabled(tenant, 'stock_alerts')}
      />
    </div>
  )
}
