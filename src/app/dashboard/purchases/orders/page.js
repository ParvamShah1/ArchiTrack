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
      {error && <p className="mb-4 status-bad">{error}</p>}
      <POList
        tab={tab}
        orders={orders}
        counts={counts}
        creditors={creditors}
        isOwner={role === 'owner'}
        autoCreate={tenant?.po_auto_create === true}
        stockAlertsOn={isFeatureEnabled(tenant, 'stock_alerts')}
        tabs={<PurchasesTabs active="orders" />}
      />
    </div>
  )
}
