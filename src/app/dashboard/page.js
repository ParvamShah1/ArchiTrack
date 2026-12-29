import Link from 'next/link'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getDashboardStats } from '@/app/actions/dashboard'
import { getUserRole } from '@/app/actions/auth'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import { getPermissions } from '@/lib/permission-guard'
import { landingPath } from '@/lib/permissions'
import DashboardReports, { DashboardReportsSkeleton } from './dashboard-reports'
import CodeToCodeInsights, { CodeToCodeInsightsSkeleton } from './code-to-code-insights'
import StockAlertCards, { StockAlertCardsSkeleton } from './stock-alert-cards'

const inr = (n) => {
  if (n == null) return '—'
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)}Cr`
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)}L`
  return `₹${Math.round(n).toLocaleString('en-IN')}`
}

export default async function DashboardPage() {
  // The dashboard surface (sales tiles, charts, KPIs) is owner-only unless the
  // owner gave a member access to it. Everyone else gets bounced to the
  // challans list as a useful landing page (or the first section that's on
  // and that they may see).
  const [role, tenant, permissions] = await Promise.all([getUserRole(), getTenant(), getPermissions()])
  const challansOn = isFeatureEnabled(tenant, 'challans')
  const codeToCodeOn = isFeatureEnabled(tenant, 'code_to_code') && permissions['code_to_code.view']
  const customersOn = isFeatureEnabled(tenant, 'customers')
  const inventoryOn = isFeatureEnabled(tenant, 'inventory')
  const stockAlertsOn = inventoryOn && isFeatureEnabled(tenant, 'stock_alerts') && permissions['inventory.stock_alerts']
  const purchaseOrdersOn = inventoryOn && isFeatureEnabled(tenant, 'purchase_orders') && permissions['purchases.orders']
  if (role && !permissions['dashboard.view']) {
    const landing = landingPath(permissions, (key) => isFeatureEnabled(tenant, key))
    if (landing) redirect(landing)
    return (
      <div>
        <h1 className="text-3xl font-bold text-neutral-900 dark:text-white">Dashboard</h1>
        <p className="text-neutral-500 mt-2">
          {role === 'owner'
            ? 'No sections are enabled for this business yet.'
            : 'You don\u2019t have access to any section yet. Ask the business owner to give you access in Settings \u2192 Team.'}
        </p>
      </div>
    )
  }

  const stats = await getDashboardStats()

  if (!stats) {
    return (
      <div>
        <h1 className="text-3xl font-bold text-neutral-900 dark:text-white">Dashboard</h1>
        <p className="text-neutral-400 mt-2">No active tenant.</p>
      </div>
    )
  }

  const {
    total_sales_month,
    month_change_pct,
    pending_payments,
    pending_invoice_count,
    inventory_total,
    inventory_breakdown,
    active_customers,
    new_customers_month,
    sales_by_day,
    recent_challans,
    is_manager,
  } = stats

  // Find the peak day for chart highlight
  const peakAmount = Math.max(...sales_by_day.map(d => d.amount), 1)
  const peakIndex = sales_by_day.findIndex(d => d.amount === peakAmount && peakAmount > 0)

  return (
    <div>
      <div className="mb-6 sm:mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-900 dark:text-white">Dashboard</h1>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        {challansOn && <StatCard label="Total Sales" value={inr(total_sales_month)} sub={
          month_change_pct != null
            ? `${month_change_pct >= 0 ? '+' : ''}${month_change_pct.toFixed(1)}% this month`
            : 'this month'
        } subClass={month_change_pct != null && month_change_pct >= 0 ? 'text-brand' : 'text-neutral-400'} />}

        {customersOn && <StatCard
          label="Pending Payments"
          value={is_manager ? inr(pending_payments) : '—'}
          sub={is_manager ? `${pending_invoice_count} ${pending_invoice_count === 1 ? 'customer' : 'customers'}` : 'manager only'}
          subClass="text-neutral-400"
        />}

        {inventoryOn && <StatCard
          label="Total Inventory"
          value={inventory_total.toLocaleString('en-IN')}
          sub={inventory_breakdown || '—'}
          subClass="text-neutral-500"
        />}

        {customersOn && <StatCard
          label="Active Customers"
          value={active_customers.toLocaleString('en-IN')}
          sub={`+${new_customers_month} this month`}
          subClass="text-brand"
        />}
      </div>

      {/* Out of stock / Low stock (wholesale feature) */}
      {(stockAlertsOn || purchaseOrdersOn) && (
        <Suspense fallback={<StockAlertCardsSkeleton />}>
          <StockAlertCards purchaseOrdersOn={purchaseOrdersOn} />
        </Suspense>
      )}

      {/* Sales Overview + Recent Challans — both come from challans */}
      {challansOn && (
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* Sales Overview chart */}
        <div className="lg:col-span-3 rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] p-5 sm:p-6">
          <div className="flex items-center justify-between mb-5">
            <p className="text-sm font-semibold text-neutral-900 dark:text-white">Sales Overview</p>
            <span className="text-xs text-neutral-500">Last 9 days</span>
          </div>
          <div className="flex gap-2 h-32 sm:h-40">
            {sales_by_day.map((d, i) => {
              // sqrt scaling — keeps the peak at 100% but lets small-but-nonzero
              // days render at a visible height instead of a 1px sliver.
              const ratio = peakAmount > 0 ? d.amount / peakAmount : 0
              const h = ratio > 0 ? Math.max(Math.sqrt(ratio) * 100, 18) : 4
              const isPeak = i === peakIndex
              return (
                <div key={i} className="flex-1 h-full flex flex-col items-center gap-2">
                  <div className="w-full flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-md bg-brand transition-all ${isPeak ? 'opacity-100' : 'opacity-40'}`}
                      style={{ height: `${h}%`, minHeight: '4px' }}
                      title={`${d.day}: ${inr(d.amount)}`}
                    />
                  </div>
                  <span className="text-[10px] sm:text-xs text-neutral-500">{d.day}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Recent challans */}
        <div className="lg:col-span-2 rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] p-5 sm:p-6">
          <div className="flex items-center justify-between mb-5">
            <p className="text-sm font-semibold text-neutral-900 dark:text-white">Recent Challans</p>
            <Link href="/dashboard/challans" className="text-xs text-brand hover:opacity-80 transition-opacity">View all</Link>
          </div>
          {recent_challans.length === 0 ? (
            <p className="text-sm text-neutral-500 py-6 text-center">No challans yet</p>
          ) : (
            <ul className="space-y-3.5">
              {recent_challans.map(c => (
                <li key={c.id}>
                  <Link
                    href={`/dashboard/challans/${c.id}`}
                    className="grid grid-cols-[auto_1fr_auto] items-center gap-3 text-sm hover:bg-neutral-100 dark:hover:bg-white/5 -mx-2 px-2 py-2 sm:py-1 rounded transition-colors"
                  >
                    <span className="text-neutral-500 tabular-nums">#{c.challan_number}</span>
                    <span className="text-neutral-700 dark:text-neutral-300 truncate">{c.customer_name}</span>
                    <span className="text-neutral-900 dark:text-white font-medium tabular-nums">{inr(parseFloat(c.total_amount) || 0)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      )}

      {/* Code to Code demand insights — streamed so the tiles above paint first */}
      {codeToCodeOn && (
        <Suspense fallback={<CodeToCodeInsightsSkeleton />}>
          <CodeToCodeInsights />
        </Suspense>
      )}

      {/* Drill-down sales reports — manager-only, streamed via Suspense */}
      {is_manager && challansOn && (
        <Suspense fallback={<DashboardReportsSkeleton />}>
          <DashboardReports />
        </Suspense>
      )}
    </div>
  )
}

function StatCard({ label, value, sub, subClass = 'text-neutral-400' }) {
  return (
    <div className="rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] p-5">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-2">{label}</p>
      <p className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white">{value}</p>
      <p className={`text-xs mt-2 ${subClass}`}>{sub}</p>
    </div>
  )
}
