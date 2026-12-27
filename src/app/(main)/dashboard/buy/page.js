import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getNav, getPhoneGroups } from '@/lib/nav-server'
import { getPurchaseOrders } from '@/app/actions/purchase-orders'
import { getPurchasesPage } from '@/app/actions/purchases'
import { Hub, HubList, HubListLoading, RowLink, canSearchShop } from '@/components/ui/hub'
import { money, shortDate } from '../challans/challan-figures'

const SHOWN = 5

// The Buy tab: its sections, filtered to what this member may open, then the
// open orders and the latest bills.
export default async function BuyHubPage() {
  const { tabs, tenant, permissions } = await getNav()
  const tab = tabs.find(x => x.key === 'buy')
  if (!tab) redirect('/dashboard')
  const has = (key) => tab.links.some(l => l.key === key)
  const ordersOn = has('purchase-orders')
  // Orders sent and still waiting for goods
  const sent = ordersOn ? getPurchaseOrders('sent') : null
  const action = ordersOn
    ? { label: 'Order', about: 'New purchase order', href: '/dashboard/purchases/orders?new=1' }
    : has('purchases') && permissions['purchases.create'] ? { label: 'Bill', about: 'Record a purchase bill', href: '/dashboard/purchases/create' } : null
  return (
    <Hub
      title={tab.label}
      groups={await getPhoneGroups(tab, tenant, permissions)}
      action={action}
      badges={{ 'purchase-orders': sent?.then(r => r.orders.length) }}
      search={canSearchShop(tabs)}
    >
      {ordersOn && (
        <Suspense fallback={<HubListLoading title="Open orders" />}>
          <OpenOrders sent={sent} />
        </Suspense>
      )}
      {has('purchases') && (
        <Suspense fallback={<HubListLoading title="Latest bills" />}>
          <LatestBills />
        </Suspense>
      )}
    </Hub>
  )
}

async function OpenOrders({ sent }) {
  const [drafts, waiting] = await Promise.all([getPurchaseOrders('drafts'), sent])
  const orders = [...drafts.orders, ...waiting.orders].sort((a, b) => new Date(b.sentAt || b.createdAt) - new Date(a.sentAt || a.createdAt))
  if (orders.length === 0) return <HubList title="Open orders"><p className="muted">No open orders.</p></HubList>
  return (
    <>
      <HubList title="Open orders">
        <div className="list-card">
          {orders.slice(0, SHOWN).map(o => (
            <RowLink
              key={o.id}
              href={`/dashboard/purchases/orders/${o.id}`}
              title={o.supplierName}
              hint={`${o.poNumber}, ${shortDate(o.sentAt || o.createdAt)}`}
              value={`${o.lineCount} ${o.lineCount === 1 ? 'item' : 'items'}`}
              valueHint={o.status === 'draft' ? 'Draft' : o.status === 'partly_received' ? 'Part received' : 'Waiting for goods'}
              tone="warn"
            />
          ))}
        </div>
      </HubList>
      {orders.length > SHOWN && <Link href="/dashboard/purchases/orders" prefetch={false} className="btn btn-soft">See all orders</Link>}
    </>
  )
}

async function LatestBills() {
  const { data } = await getPurchasesPage({ pageSize: 3 })
  return (
    <HubList title="Latest bills">
      {data.length === 0 ? <p className="muted">No bills yet.</p> : (
        <div className="list-card">
          {data.map(p => (
            <RowLink
              key={p.id}
              href={`/dashboard/purchases/${p.id}`}
              title={p.creditor?.name || 'No supplier'}
              hint={`${p.purchase_number ? `${p.purchase_number}, ` : ''}${shortDate(p.date)}`}
              value={money(p.total_amount)}
              valueHint={p.rates_pending ? 'Rates pending' : null}
              tone="warn"
            />
          ))}
        </div>
      )}
    </HubList>
  )
}
