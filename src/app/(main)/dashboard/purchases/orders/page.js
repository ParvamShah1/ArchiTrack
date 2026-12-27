import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getUserRole } from '@/app/actions/auth'
import { can } from '@/lib/permission-guard'
import { autoFillPurchaseOrders, getPurchaseOrder, getPurchaseOrders, getPOCreditors } from '@/app/actions/purchase-orders'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import { resolveLetterhead } from '@/lib/utils'
import PhoneSearch, { hasRoomForPanel } from '@/components/purchases/phone-search'
import PODetail from './[id]/po-detail'
import POList from './po-list'

// Purchases → Purchase orders (wholesale feature 'purchase_orders'). Owner/manager only.
// On a computer the picked order (?open=, else the first) opens beside the list.
export default async function PurchaseOrdersPage({ searchParams }) {
  const [tenant, role, params] = await Promise.all([getTenant(), getUserRole(), searchParams])
  if (!isFeatureEnabled(tenant, 'purchase_orders') || !isFeatureEnabled(tenant, 'inventory')) redirect('/dashboard/purchases')
  if (!(await can('purchases.orders'))) redirect('/dashboard/purchases')

  const tab = ['drafts', 'sent', 'done'].includes(params?.tab) ? params.tab : 'drafts'
  await autoFillPurchaseOrders()
  const [{ orders, counts, error }, creditors, room] = await Promise.all([getPurchaseOrders(tab), getPOCreditors(), hasRoomForPanel()])
  const picked = room ? orders.find(o => o.id === params?.open) || orders[0] : null

  return (
    <div>
      {error && <p className="mb-4 status-bad">{error}</p>}
      <POList
        startNew={params?.new === '1'}
        tab={tab}
        orders={orders}
        counts={counts}
        creditors={creditors}
        isOwner={role === 'owner'}
        autoCreate={tenant?.po_auto_create === true}
        stockAlertsOn={isFeatureEnabled(tenant, 'stock_alerts')}
        search={<PhoneSearch />}
        selectedId={picked?.id}
        panel={picked && (
          <Suspense key={picked.id} fallback={<p className="muted p-5" role="status">Loading…</p>}>
            <OrderPanel id={picked.id} tenant={tenant} creditors={creditors} />
          </Suspense>
        )}
      />
    </div>
  )
}

async function OrderPanel({ id, tenant, creditors }) {
  const data = await getPurchaseOrder(id)
  if (data.error) return <p className="status-bad p-5">{data.error}</p>
  const { businessName, address, phone, gstin } = resolveLetterhead(tenant)
  return (
    <PODetail
      key={`${data.po.id}:${data.po.updated_at}:${data.items.length}`}
      panel
      po={data.po}
      items={data.items}
      bills={data.bills}
      receipts={data.receipts}
      creditors={creditors}
      businessName={tenant?.business_name || tenant?.name || 'Business'}
      letterhead={{ businessName, address, phone, gstin }}
    />
  )
}
