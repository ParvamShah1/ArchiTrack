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
import DayChart from '@/components/ui/day-chart'
import { getMoneyOwed } from '@/app/actions/dashboard'
import { Tile } from './bits'
import OverviewTabs, { Pane } from './overview-tabs'
import { salesReportOn, panelDemandOn } from './sections'
import StockAlertCards, { StockAlertCardsSkeleton } from '../../stock-alert-cards'

const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`

// Reports → Overview: the sales tiles, stock alerts, sales chart, Code to Code
// demand and the drill-down sales reports (what the old Dashboard page showed).
export default async function OverviewPage() {
  const [role, tenant, permissions] = await Promise.all([getUserRole(), getTenant(), getPermissions()])
  const challansOn = isFeatureEnabled(tenant, 'challans')
  const customersOn = isFeatureEnabled(tenant, 'customers')
  const inventoryOn = isFeatureEnabled(tenant, 'inventory')
  const stockAlertsOn = inventoryOn && isFeatureEnabled(tenant, 'stock_alerts') && permissions['inventory.stock_alerts']
  const purchaseOrdersOn = inventoryOn && isFeatureEnabled(tenant, 'purchase_orders') && permissions['purchases.orders']
  // Money figures: owner, or a member the owner gave the dashboard to
  if (role && !permissions['dashboard.view']) redirect('/dashboard')

  const codeToCodeOn = panelDemandOn(tenant, permissions)
  const reportOn = salesReportOn(tenant, permissions)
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
  const today = days.length ? days[days.length - 1].amount : 0
  const factsOn = challansOn || customersOn || inventoryOn
  const creditorsOn = isFeatureEnabled(tenant, 'creditors') && permissions['creditors.ledger']
  const moneyOn = customersOn && is_manager

  // Phone: the parts of the overview, each headed by its own figure
  const tabs = [
    challansOn && { key: 'sales', label: 'Sales', figure: { label: 'Sold today', value: rupees(today) } },
    (moneyOn || creditorsOn) && {
      key: 'money', label: 'Money',
      figure: moneyOn ? { label: 'Still to collect', value: rupees(pending_payments), bad: pending_payments > 0 } : null,
    },
    inventoryOn && { key: 'stock', label: 'Stock', figure: { label: 'Total stock', value: `${inventory_total.toLocaleString('en-IN')} pieces` } },
  ].filter(Boolean)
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
    <div className="md:[&_header>a]:hidden">
      <ScreenHeader back="/dashboard/reports" title="Overview"><PhoneSearch /></ScreenHeader>
      <div className="flex flex-col gap-4 md:gap-5">

      <OverviewTabs tabs={tabs}>
      {factsOn && (
        <div className="hidden md:flex flex-wrap gap-3.5">
          {challansOn && <Tile label="Sold today" value={rupees(today)} />}
          {facts.map(f => <Tile key={f.label} {...f} />)}
        </div>
      )}

      {challansOn && (
        <Pane tab="sales">
          {/* Phone */}
          <section className="flex flex-col gap-2.5 md:hidden">
            <h2 className="section-title">Last 9 days</h2>
            <div className="card px-4 pt-4 pb-3"><DayChart days={days} /></div>
          </section>
          <div className="list-card md:hidden"><Fact {...facts[0]} /></div>
          {/* Computer */}
          <section className="hidden md:flex flex-col gap-[18px] px-[26px] py-6 rounded-[24px] max-md:rounded-[16px] bg-neutral-950 dark:bg-neutral-900 text-white">
            <h2 className="text-[#B9B9BE]">Sales by day, last 9 days</h2>
            <DayChart days={days} dark />
          </section>
        </Pane>
      )}

      {/* Computer: the newest challans beside who owes the most */}
      <div className={`contents ${challansOn && (moneyOn || creditorsOn) ? 'md:grid md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] md:gap-[18px] md:items-start' : ''}`}>
      {/* Recent challans */}
      {challansOn && (
        <Pane tab="sales">
        <section className="flex flex-col gap-2.5">
          <h2 className="section-title md:hidden">Recent challans</h2>
          {recent_challans.length === 0 ? (
            <p className="muted md:card md:p-5">No challans yet</p>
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
                <CardHead title="Recent challans" href="/dashboard/challans" link="See all" />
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
        <div className="grid grid-cols-2 gap-2.5 md:hidden">
          {reportOn && <Link href="/dashboard/reports/overview/sales" className="btn btn-secondary h-[50px] max-md:h-[44px] px-2.5">Sales report</Link>}
          <Link href="/dashboard/challans" className="btn btn-secondary h-[50px] max-md:h-[44px] px-2.5">All challans</Link>
        </div>
        </Pane>
      )}

      {/* Money: what customers owe, and what is owed to creditors */}
      {(moneyOn || creditorsOn) && (
        <Pane tab="money">
          <Suspense fallback={<div className="h-44 rounded-2xl max-md:rounded-[16px] bg-neutral-100 dark:bg-neutral-800 animate-pulse" />}>
            <MoneyPart
              customers={moneyOn}
              creditors={creditorsOn}
              pending={pending_payments}
              activeCustomers={active_customers}
              newCustomers={new_customers_month}
            />
          </Suspense>
        </Pane>
      )}
      </div>

      {/* Out of stock / Low stock (wholesale feature) */}
      {(stockAlertsOn || purchaseOrdersOn) && (
        <Pane tab="stock">
          <Suspense fallback={<StockAlertCardsSkeleton />}>
            <StockAlertCards purchaseOrdersOn={purchaseOrdersOn} />
          </Suspense>
        </Pane>
      )}
      {inventoryOn && permissions['inventory.view'] && (
        <Pane tab="stock" className="md:hidden">
          <div className="grid grid-cols-2 gap-2.5">
            <Link href="/dashboard/inventory" className="btn btn-secondary h-[50px] max-md:h-[44px] px-2.5">Check stock</Link>
            {stockAlertsOn && <Link href="/dashboard/inventory/stock-alerts" className="btn btn-secondary h-[50px] max-md:h-[44px] px-2.5">Low stock</Link>}
          </div>
        </Pane>
      )}

      {/* Panel demand and the sales report: on a phone each is its own screen
          (Reports, and the button above) */}
      {codeToCodeOn && (
        <div className="hidden md:block">
          <Suspense fallback={<CodeToCodeInsightsSkeleton />}>
            <CodeToCodeInsights />
          </Suspense>
        </div>
      )}

      {reportOn && (
        <div className="hidden md:block">
          <Suspense fallback={<DashboardReportsSkeleton />}>
            <DashboardReports />
          </Suspense>
        </div>
      )}
      </OverviewTabs>
      </div>
    </div>
  )
}

// '2026-12-24' as '24 Dec'
function shortDate(iso) {
  return new Date(`${String(iso).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

// Computer: the title inside a card, with a link on the right
function CardHead({ title, href, link }) {
  return (
    <div className="flex items-center justify-between gap-3 min-h-[56px] max-md:min-h-[52px] px-5">
      <h2 className="text-[17px] max-md:text-[15px] font-semibold">{title}</h2>
      {href && <Link href={href} className="link">{link}</Link>}
    </div>
  )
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

// The Money part. Phone: rows; computer: two cards side by side.
async function MoneyPart({ customers, creditors, pending, activeCustomers, newCustomers }) {
  const { owing, toPay } = await getMoneyOwed()
  return (
    <>
      <div className="list-card md:hidden">
        {customers && <Fact label="Pending payments" hint="From customers" value={rupees(pending)} />}
        {creditors && toPay != null && <Fact label="You have to pay" hint="To creditors" value={rupees(toPay)} />}
        {customers && <Fact label="Active customers" hint={`${newCustomers} new this month`} value={activeCustomers.toLocaleString('en-IN')} />}
      </div>
      {owing.length > 0 && (
        <section className="flex flex-col gap-2.5 md:gap-0 md:card">
          <h2 className="section-title md:hidden">Who owes the most</h2>
          <div className="hidden md:block"><CardHead title="Who owes the most" /></div>
          <div className="list-card md:rounded-none md:border-0 md:border-t md:bg-transparent dark:md:bg-transparent md:px-5">
            {owing.map(c => (
              <Link key={c.id} href={`/dashboard/customers/${c.id}/payments`} prefetch={false} className="row">
                <span className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="row-title">{c.name}</span>
                  {c.area && <span className="row-sub">{c.area}</span>}
                </span>
                <span className="shrink-0 flex flex-col items-end text-right">
                  <span className="row-value">{rupees(c.due)}</span>
                  <span className="status-bad text-[15px] max-md:text-[13px]">due</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
      {creditors && toPay != null && (
        <div className="list-card hidden md:flex md:px-5">
          <Fact label="You have to pay" hint="To creditors" value={rupees(toPay)} />
        </div>
      )}
    </>
  )
}
