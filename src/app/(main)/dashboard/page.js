import { Suspense } from 'react'
import Link from 'next/link'
import { ChevronRight, Plus } from 'lucide-react'
import { getDashboardStats, getToCollect, getUnsignedCount } from '@/app/actions/dashboard'
import { getStockAlerts } from '@/app/actions/stock-levels'
import { getPendingCount } from '@/app/actions/pending-items'
import { getPendingDeliveries } from '@/app/actions/purchase-orders'
import { getChallansPage } from '@/app/actions/challans'
import { getSalesByItem } from '@/app/actions/reports'
import { getUserRole } from '@/app/actions/auth'
import { getNav } from '@/lib/nav-server'
import { quickActions } from '@/lib/nav'
import { isFeatureEnabled } from '@/lib/features'
import { istStartOfMonth } from '@/lib/ist'
import DayChart from '@/components/ui/day-chart'
import OldUiLink from '@/components/ui/old-ui-link'
import {
  ListCard, RowLink, canSearchShop,
  DocIcon, PrinterIcon, ReceiptIcon, RupeeIcon, SearchIcon,
} from '@/components/ui/hub'
import PhoneHome from './phone-home'
import Loading from './loading'

const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`
const ACTION_ICONS = { challan: DocIcon, walkin: PrinterIcon, quotation: ReceiptIcon, payment: RupeeIcon }
const LATEST = 6

// Home. On a phone it asks "Who is it for?" (phone-home.js); on a computer it is
// "Today". Everyone lands here. Money figures follow the dashboard and customer
// ledger permissions. The frame shows first, the numbers follow.
export default async function HomePage() {
  const [{ tenant, permissions, tabs }, role] = await Promise.all([getNav(), getUserRole()])
  const actions = quickActions(tenant, permissions)
  const has = (key) => tabs.some(t => t.links.some(l => l.key === key))

  if (tabs.length === 0 && actions.length === 0) {
    return (
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{tenant?.name || 'ArchiTrack'}</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-2">
          {role === 'owner'
            ? 'No sections are enabled for this business yet.'
            : 'You don\u2019t have access to any section yet. Ask the business owner to give you access in Settings \u2192 Team.'}
        </p>
        <Link href="/dashboard/account" className="inline-flex items-center gap-2 mt-4 font-semibold underline underline-offset-4">Account</Link>
      </div>
    )
  }

  // Started here once, read by both layouts
  const stats = permissions['dashboard.view'] ? getDashboardStats() : Promise.resolve(null)
  const alerts = has('stock-alerts') ? getStockAlerts() : Promise.resolve(null)
  const pending = has('pending') ? getPendingCount() : Promise.resolve(0)
  const deliveries = has('purchase-orders') ? getPendingDeliveries() : Promise.resolve(null)
  const lowStock = alerts.then(a => (a ? a.out.length + a.low.length : 0))
  const ordersDue = deliveries.then(d => d?.length || 0)

  return (
    <div>
      <PhoneHome
        tenant={tenant}
        permissions={permissions}
        tabs={tabs}
        figures={{
          pending, lowStock, ordersDue,
          unsigned: has('unsigned') ? getUnsignedCount() : Promise.resolve(0),
          soldToday: stats.then(soldToday),
          toCollect: stats.then(s => (s?.is_manager ? s.pending_payments : has('customers') && permissions['customers.ledger'] ? getToCollect() : 0)),
        }}
      />
      <Suspense fallback={<div className="hidden md:block"><Loading /></div>}>
        <Today {...{ tenant, permissions, tabs, actions, stats, lowStock, pending, ordersDue }} />
      </Suspense>
      <p className="mt-6 text-center md:text-left empty:hidden"><OldUiLink /></p>
    </div>
  )
}

// The last day of the dashboard's daily sales
const soldToday = (stats) => stats?.sales_by_day?.at(-1)?.amount || 0

// Home on a computer
async function Today({ tenant, permissions, tabs, actions, ...figures }) {
  const latestOn = permissions['dashboard.view'] && isFeatureEnabled(tenant, 'challans') && permissions['challans.view']
  const [stats, alertCount, pendingCount, ordersDue, latest] = await Promise.all([
    figures.stats, figures.lowStock, figures.pending, figures.ordersDue,
    latestOn ? getChallansPage({ pageSize: LATEST }) : null,
  ])

  const days = stats?.sales_by_day || []
  const showDues = !!stats?.is_manager

  // What needs attention today
  const todo = []
  if (showDues && stats.pending_payments > 0) {
    todo.push({ key: 'dues', href: '/dashboard/customers', title: `${rupees(stats.pending_payments)} to collect`, hint: `From ${stats.pending_invoice_count} ${stats.pending_invoice_count === 1 ? 'customer' : 'customers'}` })
  }
  if (alertCount > 0) {
    todo.push({ key: 'stock', href: '/dashboard/inventory/stock-alerts', title: `${alertCount} ${alertCount === 1 ? 'item' : 'items'} low or out`, hint: 'Order from your suppliers' })
  }
  if (pendingCount > 0) {
    todo.push({ key: 'pending', href: '/dashboard/challans/pending', title: `${pendingCount} pending ${pendingCount === 1 ? 'item' : 'items'}`, hint: 'Goods still to deliver' })
  }
  const badges = { 'stock-alerts': alertCount, pending: pendingCount, 'purchase-orders': ordersDue }
  const canSearch = canSearchShop(tabs)
  const trackSigned = tenant?.track_signed_challans === true

  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })

  return (
      <div className="hidden md:flex flex-col gap-5 leading-[1.35]">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="page-title">{today}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {canSearch && (
              <form action="/dashboard/search" className="w-[320px] max-w-full">
                <label className="search">
                  <SearchIcon size={21} />
                  <input type="search" name="q" placeholder="Challan, customer or phone" aria-label="Search" />
                </label>
              </form>
            )}
            {[...actions].reverse().filter(a => a.key === 'payment' || a.key === 'challan').map(a => {
              const Icon = a.key === 'challan' ? Plus : ACTION_ICONS[a.key]
              return (
                <Link key={a.key} href={a.href} prefetch={false} className={`btn ${a.key === 'challan' ? 'btn-primary' : 'btn-secondary'}`}>
                  <Icon size={20} strokeWidth={2} /> {a.label}
                </Link>
              )
            })}
          </div>
        </header>

        <div className="flex flex-wrap items-stretch gap-[18px]">
          <div className="flex-[999_1_600px] min-w-0 flex flex-col gap-[18px]">
            {stats && (
              <div className="flex flex-col gap-[22px] px-[26px] py-6 rounded-3xl bg-[#131315] dark:bg-neutral-900 text-white">
                <div className="flex flex-wrap justify-between gap-4">
                  <span className="flex flex-col gap-1.5">
                    <span className="text-[#B9B9BE]">Sold today</span>
                    <span className="text-[56px] font-semibold leading-none tracking-tighter tabular-nums">{rupees(soldToday(stats))}</span>
                  </span>
                  <span className="flex gap-9">
                    <span className="flex flex-col gap-1.5">
                      <span className="text-[#B9B9BE]">This month</span>
                      <span className="text-2xl font-semibold tabular-nums">{rupees(stats.total_sales_month)}</span>
                    </span>
                    {showDues && (
                      <span className="flex flex-col gap-1.5">
                        <span className="text-[#B9B9BE]">To collect</span>
                        <span className="text-2xl font-semibold tabular-nums">{rupees(stats.pending_payments)}</span>
                      </span>
                    )}
                  </span>
                </div>
                <DayChart days={days} dark />
              </div>
            )}

            {stats && latest && (
              <section className="flex-1 flex flex-col rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 overflow-hidden">
                <div className="flex items-center justify-between gap-3 min-h-[56px] px-5">
                  <h2 className="text-[17px] font-semibold">Latest challans</h2>
                  <Link href="/dashboard/challans" className="font-semibold underline underline-offset-[3px]">See all</Link>
                </div>
                {latest.data.length === 0 ? (
                  <p className="px-5 pb-6 text-neutral-600 dark:text-neutral-400">No challans yet</p>
                ) : (
                  <table className="w-full tabular-nums">
                    <thead>
                      <tr className="text-sm font-medium text-neutral-600 dark:text-neutral-400">
                        <th scope="col" className="text-left font-medium px-5 py-2.5 border-b border-neutral-100 dark:border-neutral-800">No.</th>
                        <th scope="col" className="text-left font-medium px-5 py-2.5 border-b border-neutral-100 dark:border-neutral-800">Customer</th>
                        {trackSigned && <th scope="col" className="text-left font-medium px-5 py-2.5 border-b border-neutral-100 dark:border-neutral-800">Signed copy</th>}
                        <th scope="col" className="text-right font-medium px-5 py-2.5 border-b border-neutral-100 dark:border-neutral-800">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {latest.data.map(c => (
                        <tr key={c.id} className="hover:bg-neutral-50 dark:hover:bg-white/5 [&:last-child>*]:border-b-0">
                          <th scope="row" className="text-left font-semibold px-5 py-[13px] border-b border-neutral-100 dark:border-neutral-800">
                            <Link href={`/dashboard/challans/${c.id}`} className="hover:underline">{c.challan_number}</Link>
                          </th>
                          <td className="px-5 py-[13px] border-b border-neutral-100 dark:border-neutral-800">{c.customer_name}{c.is_walkin && <span className="muted">, walk-in</span>}</td>
                          {trackSigned && (
                            <td className="px-5 py-[13px] border-b border-neutral-100 dark:border-neutral-800">
                              {c.signed_copy_received ? 'Signed' : <span className="status-warn">Not signed</span>}
                            </td>
                          )}
                          <td className="text-right px-5 py-[13px] border-b border-neutral-100 dark:border-neutral-800">{rupees(c.total_amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            )}

            {!stats && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-[18px]">
                {tabs.flatMap(t => t.groups).map(g => (
                  <section key={g.label} className="flex flex-col gap-2.5">
                    <h2 className="text-base font-medium text-neutral-600 dark:text-neutral-400">{g.label}</h2>
                    <ListCard>{g.links.map(l => <RowLink key={l.key} href={l.href} title={l.label} hint={l.hint} badge={badges[l.key]} />)}</ListCard>
                  </section>
                ))}
              </div>
            )}
          </div>

          {(todo.length > 0 || stats) && (
            <div className="flex-[1_1_330px] min-w-0 flex flex-col gap-[18px]">
              <section className="flex flex-col rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                <h2 className="flex items-center min-h-[56px] px-5 text-[17px] font-semibold">To do</h2>
                <div className="flex flex-col px-5 pb-3 divide-y divide-neutral-100 dark:divide-neutral-800">
                  {todo.length === 0 && <p className="pb-3 text-neutral-600 dark:text-neutral-400">Nothing waiting on you.</p>}
                  {todo.map(t => (
                    <Link key={t.key} href={t.href} className="flex items-center gap-3.5 min-h-[70px] py-2">
                      <span className="flex-1 min-w-0 flex flex-col gap-px">
                        <span className="text-[17px] font-semibold leading-tight">{t.title}</span>
                        <span className="text-[15px] text-neutral-600 dark:text-neutral-400">{t.hint}</span>
                      </span>
                      <ChevronRight size={20} className="shrink-0 text-neutral-600 dark:text-neutral-400" />
                    </Link>
                  ))}
                </div>
              </section>
              {stats && isFeatureEnabled(tenant, 'challans') && (
                <Suspense fallback={null}>
                  <BestSellers />
                </Suspense>
              )}
            </div>
          )}
        </div>

        {stats && (
          <section className="flex flex-wrap items-center gap-x-10 gap-y-3 px-5 py-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
            <h2 className="text-[17px] font-semibold">This month</h2>
            <dl className="flex-1 flex flex-wrap gap-x-10 gap-y-3">
              <Fact label="Sold" value={rupees(stats.total_sales_month)} sub={stats.month_change_pct != null ? `${stats.month_change_pct >= 0 ? '+' : ''}${stats.month_change_pct.toFixed(1)}% on last month` : null} />
              {isFeatureEnabled(tenant, 'inventory') && <Fact label="Stock" value={`${stats.inventory_total.toLocaleString('en-IN')} pieces`} />}
              {isFeatureEnabled(tenant, 'customers') && <Fact label="Customers" value={stats.active_customers.toLocaleString('en-IN')} sub={`${stats.new_customers_month} new`} />}
            </dl>
            <Link href="/dashboard/reports/overview" className="link">Open reports</Link>
          </section>
        )}
      </div>
  )
}

// The stock items sold most this month (same figures as the sales report by item)
async function BestSellers() {
  const { items } = await getSalesByItem({ startDate: istStartOfMonth(new Date()) })
  const top = items.filter(i => i.productType !== 'Not from stock' && i.quantity > 0).slice(0, 4)
  if (top.length === 0) return null
  return (
    <section className="flex-1 flex flex-col rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
      <h2 className="flex items-center min-h-[56px] px-5 text-[17px] font-semibold">Best sellers this month</h2>
      <ul className="flex flex-col px-5 pb-3 divide-y divide-neutral-100 dark:divide-neutral-800">
        {top.map(i => (
          <li key={i.key} className="flex items-center justify-between gap-3 min-h-[60px] py-2">
            <span className="min-w-0 text-[17px] font-semibold leading-tight break-words">{i.name}</span>
            <span className="shrink-0 flex flex-col items-end text-right tabular-nums">
              <span className="text-[17px] font-semibold">{i.quantity.toLocaleString('en-IN')}</span>
              <span className="text-[15px] muted">sold</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Fact({ label, value, sub }) {
  return (
    <div className="flex items-baseline gap-2">
      <dt className="muted">{label}</dt>
      <dd className="flex items-baseline gap-2 tabular-nums">
        <span className="text-[17px] font-semibold">{value}</span>
        {sub && <span className="text-[15px] muted">{sub}</span>}
      </dd>
    </div>
  )
}
