import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getNav, getPhoneGroups } from '@/lib/nav-server'
import { isFeatureEnabled } from '@/lib/features'
import { getDashboardStats, getMoneyOwed } from '@/app/actions/dashboard'
import { Hub, HubList, HubListLoading, canSearchShop } from '@/components/ui/hub'

const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`

// The Reports tab: its sections, filtered to what this member may open, then
// this month's figures (dashboard permission).
export default async function ReportsHubPage() {
  const { tabs, tenant, permissions } = await getNav()
  const tab = tabs.find(x => x.key === 'reports')
  if (!tab) redirect('/dashboard')
  return (
    <Hub title={tab.label} groups={await getPhoneGroups(tab, tenant, permissions)} search={canSearchShop(tabs)}>
      {permissions['dashboard.view'] && (
        <Suspense fallback={<HubListLoading title="This month" />}>
          <ThisMonth tenant={tenant} creditorsOn={isFeatureEnabled(tenant, 'creditors') && permissions['creditors.ledger']} />
        </Suspense>
      )}
    </Hub>
  )
}

async function ThisMonth({ tenant, creditorsOn }) {
  const [stats, owed] = await Promise.all([getDashboardStats(), creditorsOn ? getMoneyOwed() : null])
  const facts = stats ? [
    isFeatureEnabled(tenant, 'challans') && { label: 'Sold', value: rupees(stats.total_sales_month) },
    stats.is_manager && isFeatureEnabled(tenant, 'customers') && { label: 'Still to collect', value: rupees(stats.pending_payments), due: stats.pending_payments > 0 },
    owed?.toPay != null && { label: 'You have to pay', value: rupees(owed.toPay), due: owed.toPay > 0 },
  ].filter(Boolean) : []
  if (facts.length === 0) return null
  return (
    <HubList title="This month">
      <dl className="list-card">
        {facts.map(f => (
          <div key={f.label} className="flex items-center justify-between gap-4 min-h-[44px] py-1.5">
            <dt className="muted">{f.label}</dt>
            <dd className={`text-right tabular-nums ${f.due ? 'status-bad' : 'font-semibold'}`}>{f.value}</dd>
          </div>
        ))}
      </dl>
    </HubList>
  )
}
