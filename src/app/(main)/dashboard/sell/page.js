import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getNav, getPhoneGroups } from '@/lib/nav-server'
import { getPendingCount } from '@/app/actions/pending-items'
import { getUnsignedCount } from '@/app/actions/dashboard'
import { getChallansPage } from '@/app/actions/challans'
import { Hub, HubList, HubListLoading, RowLink, canSearchShop } from '@/components/ui/hub'
import { money, shortDate, receiptDue, receiptPaid } from '../challans/challan-figures'

// The Sell tab: its sections, filtered to what this member may open, then the
// latest challans.
export default async function SellHubPage() {
  const { tabs, tenant, permissions } = await getNav()
  const tab = tabs.find(x => x.key === 'sell')
  if (!tab) redirect('/dashboard')
  const has = (key) => tab.links.some(l => l.key === key)
  const badges = {
    pending: has('pending') ? getPendingCount() : null,
    unsigned: has('unsigned') ? getUnsignedCount() : null,
  }
  return (
    <Hub
      title={tab.label}
      groups={await getPhoneGroups(tab, tenant, permissions)}
      action={has('challans') && permissions['challans.create'] ? { label: 'Challan', about: 'New challan', href: '/dashboard/challans/create' } : null}
      badges={badges}
      search={canSearchShop(tabs)}
    >
      {has('challans') && (
        <Suspense fallback={<HubListLoading title="Latest challans" rows={5} />}>
          <LatestChallans showPaid={tenant?.highlight_pending_receipts === true} />
        </Suspense>
      )}
    </Hub>
  )
}

// What is paid shows as on the challan list: only for counter receipts, when
// the business has that setting on.
async function LatestChallans({ showPaid }) {
  const { data } = await getChallansPage({ pageSize: 5 })
  if (data.length === 0) return <HubList title="Latest challans"><p className="muted">No challans yet.</p></HubList>
  return (
    <>
      <HubList title="Latest challans">
        <div className="list-card">
          {data.map(c => {
            const due = showPaid ? receiptDue(c) : 0
            return (
              <RowLink
                key={c.id}
                href={`/dashboard/challans/${c.id}`}
                title={c.customer_name}
                hint={`#${c.challan_number}, ${shortDate(c.date)}${c.is_walkin ? ', walk-in' : ''}`}
                value={money(c.total_amount)}
                valueHint={due > 0 ? `${money(due)} due` : showPaid && receiptPaid(c) ? 'Paid' : null}
                due={due > 0}
              />
            )
          })}
        </div>
      </HubList>
      <Link href="/dashboard/challans" prefetch={false} className="btn btn-soft">See all challans</Link>
    </>
  )
}
