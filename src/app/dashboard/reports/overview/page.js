import Link from 'next/link'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getDashboardStats } from '@/app/actions/dashboard'
import { getUserRole } from '@/app/actions/auth'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import { getPermissions } from '@/lib/permission-guard'
import DashboardReports, { DashboardReportsSkeleton } from '../../dashboard-reports'
import CodeToCodeInsights, { CodeToCodeInsightsSkeleton } from '../../code-to-code-insights'
import ScreenHeader from '@/components/ui/screen-header'
import PhoneSearch from './phone-search'
import { istDaysAgo } from '@/lib/ist'
import { Figure, Tile, BarList } from './bits'
import StockAlertCards, { StockAlertCardsSkeleton } from '../../stock-alert-cards'

const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`

// Reports → Overview: the sales tiles, stock alerts, sales chart, Code to Code
// demand and the drill-down sales reports (what the old Dashboard page showed).
export default async function OverviewPage() {
  const [role, tenant, permissions] = await Promise.all([getUserRole(), getTenant(), getPermissions()])
  const challansOn = isFeatureEnabled(tenant, 'challans')
  const codeToCodeOn = isFeatureEnabled(tenant, 'code_to_code') && permissions['code_to_code.view']
  const customersOn = isFeatureEnabled(tenant, 'customers')
  const inventoryOn = isFeatureEnabled(tenant, 'inventory')
  const stockAlertsOn = inventoryOn && isFeatureEnabled(tenant, 'stock_alerts') && permissions['inventory.stock_alerts']
  const purchaseOrdersOn = inventoryOn && isFeatureEnabled(tenant, 'purchase_orders') && permissions['purchases.orders']
  // Money figures: owner, or a member the owner gave the dashboard to
  if (role && !permissions['dashboard.view']) redirect('/dashboard')

  const stats = await getDashboardStats()

  if (!stats) {
    return (
      <div>
        <ScreenHeader back="/dashboard/reports" title="Overview" />
        <p className="muted">No active tenant.</p>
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

  const days = sales_by_day || []
  const peak = Math.max(...days.map(d => d.amount), 1)
  const today = days.length ? days[days.length - 1].amount : 0
  const factsOn = challansOn || customersOn || inventoryOn
  // The last day in the list is today, the ones before it count back from it
  const dayRows = days.map((d, i) => {
    const back = days.length - 1 - i
    return { key: i, label: back === 0 ? 'Today' : shortDate(istDaysAgo(back)), value: d.amount, text: rupees(d.amount), on: back === 0 }
  })

  const facts = [
    challansOn && {
      label: 'Sold this month',
      value: rupees(total_sales_month),
      hint: month_change_pct != null ? `${month_change_pct >= 0 ? '+' : ''}${month_change_pct.toFixed(1)}% on last month` : null,
    },
    customersOn && {
      label: 'Pending payments',
      value: is_manager ? rupees(pending_payments) : '—',
      hint: is_manager ? `${pending_invoice_count} ${pending_invoice_count === 1 ? 'customer' : 'customers'}` : 'Manager only',
      bad: is_manager && pending_payments > 0,
    },
    inventoryOn && {
      label: 'Total stock',
      value: inventory_total.toLocaleString('en-IN'),
      unit: 'pieces',
      hint: inventory_breakdown || null,
    },
    customersOn && {
      label: 'Active customers',
      value: active_customers.toLocaleString('en-IN'),
      hint: `${new_customers_month} new this month`,
    },
  ].filter(Boolean)

  return (
    <div>
      <ScreenHeader back="/dashboard/reports" title="Overview"><PhoneSearch /></ScreenHeader>
      <div className="flex flex-col gap-4 md:gap-5">

      {/* Sold today and the last 9 days */}
      {challansOn && (
        <>
          <Figure label="Sold today" value={rupees(today)} className="md:hidden" />
          <section className="flex flex-col gap-2.5 md:hidden">
            <h2 className="section-title">Last 9 days</h2>
            <BarList rows={dayRows} />
          </section>
        </>
      )}

      {factsOn && (
        <>
          <div className="list-card md:hidden">
            {facts.map(f => <Fact key={f.label} {...f} />)}
          </div>
          <div className="hidden md:flex flex-wrap gap-3.5">
            {challansOn && <Tile label="Sold today" value={rupees(today)} />}
            {facts.map(f => <Tile key={f.label} {...f} />)}
          </div>
        </>
      )}

      {challansOn && (
        <section className="hidden md:flex flex-col gap-[18px] px-[26px] py-6 rounded-[24px] bg-neutral-950 dark:bg-neutral-900 text-white">
          <h2 className="text-[#B9B9BE]">Sales by day</h2>
          <Bars days={days} peak={peak} />
        </section>
      )}

      {/* Recent challans */}
      {challansOn && (
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="section-title">Recent challans</h2>
            <Link href="/dashboard/challans" className="link">View all</Link>
          </div>
          {recent_challans.length === 0 ? (
            <p className="muted">No challans yet</p>
          ) : (
            <>
              <div className="list-card md:hidden">
                {recent_challans.map(c => (
                  <Link key={c.id} href={`/dashboard/challans/${c.id}`} className="row">
                    <span className="flex-1 min-w-0 flex flex-col gap-px">
                      <span className="row-title">{c.customer_name}</span>
                      <span className="row-sub tabular-nums">#{c.challan_number}{c.date ? `, ${shortDate(c.date)}` : ''}</span>
                    </span>
                    <span className="row-value shrink-0">{rupees(parseFloat(c.total_amount) || 0)}</span>
                  </Link>
                ))}
              </div>
              <div className="card overflow-hidden hidden md:block">
                <div className="overflow-x-auto">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th scope="col">No.</th>
                        <th scope="col">Customer</th>
                        <th scope="col">Date</th>
                        <th scope="col" className="num">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent_challans.map(c => (
                        <tr key={c.id}>
                          <td className="font-semibold">
                            <Link href={`/dashboard/challans/${c.id}`} className="hover:underline">{c.challan_number}</Link>
                          </td>
                          <td>{c.customer_name}</td>
                          <td>{c.date ? shortDate(c.date) : '-'}</td>
                          <td className="num">{rupees(parseFloat(c.total_amount) || 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {/* Out of stock / Low stock (wholesale feature) */}
      {(stockAlertsOn || purchaseOrdersOn) && (
        <Suspense fallback={<StockAlertCardsSkeleton />}>
          <StockAlertCards purchaseOrdersOn={purchaseOrdersOn} />
        </Suspense>
      )}

      {/* Code to Code demand insights — streamed so the figures above paint first */}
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
    </div>
  )
}

// '2026-12-24' as '24 Dec'
function shortDate(iso) {
  return new Date(`${String(iso).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

// One fact in the list: label (and a muted line) on the left, figure on the right
function Fact({ label, value, unit, hint }) {
  return (
    <div className="row">
      <span className="flex-1 min-w-0 flex flex-col gap-px">
        <span className="row-title">{label}</span>
        {hint && <span className="row-sub">{hint}</span>}
      </span>
      <span className="shrink-0 flex flex-col items-end text-right">
        <span className="row-value">{value}</span>
        {unit && <span className="row-sub font-semibold">{unit}</span>}
      </span>
    </div>
  )
}

// Last 9 days as bars; today in the brand colour. Square-root heights so a
// small day still shows next to a big one.
function Bars({ days, peak }) {
  return (
    <div role="img" aria-label={`Sales, last 9 days: ${days.map(d => `${d.day} ${rupees(d.amount)}`).join(', ')}`} className="grid grid-cols-9 gap-2 items-end">
      {days.map((d, i) => {
        const last = i === days.length - 1
        const h = d.amount > 0 ? Math.max(Math.round(Math.sqrt(d.amount / peak) * 150), 8) : 4
        return (
          <span key={i} className={`flex flex-col items-center gap-1.5 text-xs ${last ? 'text-white' : 'text-[#B9B9BE]'}`} title={`${d.day}: ${rupees(d.amount)}`}>
            <span className={`w-full rounded-[5px] ${last ? 'bg-brand' : 'bg-[#3A3A40] dark:bg-[#4A4A52]'}`} style={{ height: `${h}px` }} />
            {last ? 'Today' : d.day}
          </span>
        )
      })}
    </div>
  )
}
