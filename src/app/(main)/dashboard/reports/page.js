import { redirect } from 'next/navigation'
import { getNav } from '@/lib/nav-server'
import { isFeatureEnabled } from '@/lib/features'
import { getDashboardStats, getMoneyOwed } from '@/app/actions/dashboard'
import { Hub, canSearchShop } from '@/components/ui/hub'
import { salesReportOn, panelDemandOn } from './overview/sections'

const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`

// The Reports tab: this month's figures (dashboard permission), then its
// sections, filtered to what this member may open.
export default async function ReportsHubPage() {
  const { tabs, tenant, permissions } = await getNav()
  const tab = tabs.find(x => x.key === 'reports')
  if (!tab) redirect('/dashboard')
  const creditorsOn = isFeatureEnabled(tenant, 'creditors') && permissions['creditors.ledger']
  const [stats, owed] = await Promise.all([
    permissions['dashboard.view'] ? getDashboardStats() : null,
    permissions['dashboard.view'] && creditorsOn ? getMoneyOwed() : null,
  ])
  const facts = stats ? [
    isFeatureEnabled(tenant, 'challans') && { label: 'Sold', value: rupees(stats.total_sales_month) },
    stats.is_manager && isFeatureEnabled(tenant, 'customers') && { label: 'Still to collect', value: rupees(stats.pending_payments), due: stats.pending_payments > 0 },
    owed?.toPay != null && { label: 'You have to pay', value: rupees(owed.toPay), due: owed.toPay > 0 },
  ].filter(Boolean) : []

  // Two parts of the overview that are screens of their own on a phone
  const links = tab.groups[0].links.flatMap(l => (l.key === 'overview' && salesReportOn(tenant, permissions)
    ? [l, { key: 'sales-report', label: 'Sales report', hint: 'By item or challan, with Excel', href: '/dashboard/reports/overview/sales' }]
    : [l]))
  if (panelDemandOn(tenant, permissions)) links.push({ key: 'panel-demand', label: 'Panel demand', hint: 'Best-selling panels and categories', href: '/dashboard/reports/overview/panels' })

  return (
    <Hub tab={{ ...tab, groups: [{ ...tab.groups[0], links }] }} search={canSearchShop(tabs)}>
      {facts.length > 0 && (
        <section className="flex flex-col gap-2.5 mb-4">
          <h2 className="section-title">This month</h2>
          <dl className="list-card">
            {facts.map(f => (
              <div key={f.label} className="flex items-center justify-between gap-4 min-h-[48px] py-1.5">
                <dt className="muted">{f.label}</dt>
                <dd className={`text-right tabular-nums ${f.due ? 'status-bad' : 'font-semibold'}`}>{f.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </Hub>
  )
}
