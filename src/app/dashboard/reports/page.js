import { redirect } from 'next/navigation'
import { getNav } from '@/lib/nav-server'
import { isFeatureEnabled } from '@/lib/features'
import { getDashboardStats } from '@/app/actions/dashboard'
import { Hub, canSearchShop } from '@/components/ui/hub'

const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`

// The Reports tab: this month's figures (dashboard permission), then its
// sections, filtered to what this member may open.
export default async function ReportsHubPage() {
  const { tabs, tenant, permissions } = await getNav()
  const tab = tabs.find(x => x.key === 'reports')
  if (!tab) redirect('/dashboard')
  const stats = permissions['dashboard.view'] ? await getDashboardStats() : null
  const facts = stats ? [
    isFeatureEnabled(tenant, 'challans') && { label: 'Sold', value: rupees(stats.total_sales_month) },
    stats.is_manager && isFeatureEnabled(tenant, 'customers') && { label: 'Still to collect', value: rupees(stats.pending_payments), due: stats.pending_payments > 0 },
  ].filter(Boolean) : []

  return (
    <Hub tab={tab} search={canSearchShop(tabs)}>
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
