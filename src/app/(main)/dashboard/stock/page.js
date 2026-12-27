import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getNav, getPhoneGroups } from '@/lib/nav-server'
import { getStockAlerts } from '@/app/actions/stock-levels'
import { Hub, HubList, HubListLoading, RowLink, canSearchShop } from '@/components/ui/hub'

const SHOWN = 6

// The Stock tab: its sections, filtered to what this member may open, then the
// items that are out or running low.
export default async function StockHubPage() {
  const { tabs, tenant, permissions } = await getNav()
  const tab = tabs.find(x => x.key === 'stock')
  if (!tab) redirect('/dashboard')
  const has = (key) => tab.links.some(l => l.key === key)
  const alerts = has('stock-alerts') ? getStockAlerts() : null
  return (
    <Hub
      title={tab.label}
      groups={await getPhoneGroups(tab, tenant, permissions)}
      // Stock is added on the stock page: tap an item there
      action={has('inventory') && permissions['inventory.edit'] ? { label: 'Add', about: 'Add stock', href: '/dashboard/inventory' } : null}
      badges={{ 'stock-alerts': alerts?.then(a => (a ? a.out.length + a.low.length : 0)) }}
      search={canSearchShop(tabs)}
    >
      {alerts && (
        <Suspense fallback={<HubListLoading title="Needs ordering" />}>
          <NeedsOrdering alerts={alerts} showOrders={tabs.some(t => t.links.some(l => l.key === 'purchase-orders'))} />
        </Suspense>
      )}
    </Hub>
  )
}

async function NeedsOrdering({ alerts, showOrders }) {
  const found = await alerts
  if (!found || found.error) return null
  const items = [...found.out, ...found.low]
  if (items.length === 0) return <HubList title="Needs ordering"><p className="muted">Nothing is running low.</p></HubList>
  return (
    <>
      <HubList title="Needs ordering">
        <div className="list-card">
          {items.slice(0, SHOWN).map(i => (
            <RowLink
              key={i.key}
              href="/dashboard/inventory/stock-alerts"
              title={i.realName}
              hint={showOrders && i.po ? `On ${i.po.poNumber}` : `Keep at least ${i.lowLevel.toLocaleString('en-IN')}`}
              value={i.quantity.toLocaleString('en-IN')}
              valueHint="left"
              due
            />
          ))}
        </div>
      </HubList>
      {items.length > SHOWN && <Link href="/dashboard/inventory/stock-alerts" prefetch={false} className="btn btn-soft">See all {items.length} items</Link>}
    </>
  )
}
