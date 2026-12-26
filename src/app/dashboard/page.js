import { Suspense } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { getDashboardStats } from '@/app/actions/dashboard'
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
import {
  ListCard, RowLink, NAV_ICONS, SETTINGS_ICONS, canSearchShop,
  DocIcon, PrinterIcon, ReceiptIcon, RupeeIcon, AccountIcon, SearchIcon,
} from '@/components/ui/hub'

const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`
const ACTION_ICONS = { challan: DocIcon, walkin: PrinterIcon, quotation: ReceiptIcon, payment: RupeeIcon }
const LATEST = 6

// Home ("Today" on a computer). Everyone lands here: the things started many
// times a day, what needs attention, and a way into every section. Money
// figures show only with the dashboard permission (owner by default).
export default async function HomePage() {
  const [{ tenant, permissions, tabs }, role] = await Promise.all([getNav(), getUserRole()])
  const actions = quickActions(tenant, permissions)
  const stockAlertsOn = isFeatureEnabled(tenant, 'inventory') && isFeatureEnabled(tenant, 'stock_alerts') && permissions['inventory.stock_alerts']
  const pendingOn = tabs.some(t => t.links.some(l => l.key === 'pending'))
  const ordersOn = tabs.some(t => t.links.some(l => l.key === 'purchase-orders'))
  const latestOn = permissions['dashboard.view'] && isFeatureEnabled(tenant, 'challans') && permissions['challans.view']

  const [stats, alerts, pendingCount, deliveries, latest] = await Promise.all([
    permissions['dashboard.view'] ? getDashboardStats() : null,
    stockAlertsOn ? getStockAlerts() : null,
    pendingOn ? getPendingCount() : 0,
    ordersOn ? getPendingDeliveries() : null,
    latestOn ? getChallansPage({ pageSize: LATEST }) : null,
  ])

  const days = stats?.sales_by_day || []
  const soldToday = days.length ? days[days.length - 1].amount : 0
  const peak = Math.max(...days.map(d => d.amount), 1)
  const showDues = !!stats?.is_manager
  const alertCount = alerts ? alerts.out.length + alerts.low.length : 0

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
  const badges = { 'stock-alerts': alertCount, pending: pendingCount, 'purchase-orders': deliveries?.length || 0 }
  const canSearch = canSearchShop(tabs)
  // Phone tiles: Code to Code comes after Buy, as in the design
  const groups = tabs.flatMap(t => t.groups)
  const isCode = (g) => g.links.some(l => l.key === 'code-to-code')
  const isReport = (g) => g.links.some(l => l.key === 'overview' || l.key === 'salespersons')
  const phoneGroups = [...groups.filter(g => !isCode(g) && !isReport(g)), ...groups.filter(isCode), ...groups.filter(isReport)]
  const trackSigned = tenant?.track_signed_challans === true

  // Settings categories, opened straight from Home (same conditions as the Settings page)
  const settings = role !== 'owner' ? [] : [
    { key: 'business', label: 'Business' },
    { key: 'team', label: 'Team' },
    { key: 'documents', label: 'Bill printing' },
    isFeatureEnabled(tenant, 'inventory') && { key: 'inventory', label: 'Sizes' },
    isFeatureEnabled(tenant, 'inventory') && { key: 'warehouses', label: 'Warehouses' },
    { key: 'appearance', label: 'Colour' },
    isFeatureEnabled(tenant, 'salespersons') && { key: 'salespersons', label: 'Staff names' },
  ].filter(Boolean)

  const tenantName = tenant?.name || 'ArchiTrack'
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })
  const nothing = tabs.length === 0 && actions.length === 0

  if (nothing) {
    return (
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{tenantName}</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-2">
          {role === 'owner'
            ? 'No sections are enabled for this business yet.'
            : 'You don\u2019t have access to any section yet. Ask the business owner to give you access in Settings \u2192 Team.'}
        </p>
        <Link href="/dashboard/account" className="inline-flex items-center gap-2 mt-4 font-semibold underline underline-offset-4">Account</Link>
      </div>
    )
  }

  return (
    <div>
      {/* ===== Phone ===== */}
      <div className="md:hidden flex flex-col gap-3.5 -mt-1 -mx-1 sm:mx-0 leading-[1.35]">
        <header className="flex items-center gap-2.5 px-1">
          <span className="grid place-items-center shrink-0 w-9 h-9 rounded-[10px] overflow-hidden bg-[#131315]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={tenant?.logo_url || '/architrack-mark.png'} alt="" className={tenant?.logo_url ? 'w-full h-full object-cover' : 'w-5 h-5 object-contain'} />
          </span>
          <h1 className="flex-1 min-w-0 text-[19px] font-semibold truncate">{tenantName}</h1>
          <Link href="/dashboard/account" aria-label="Account" className="grid place-items-center w-11 h-11 -mr-2.5 rounded-full hover:bg-neutral-100 dark:hover:bg-white/10">
            <AccountIcon size={24} />
          </Link>
        </header>

        {canSearch && (
          <Link href="/dashboard/search" className="search px-[18px]">
            <SearchIcon size={22} /> <span>Search anything in your shop</span>
          </Link>
        )}

        {(stats || actions.length > 0) && (
          <div className="flex flex-col gap-[18px] px-3.5 pt-[18px] pb-4 rounded-[22px] bg-[#131315] dark:bg-neutral-900 text-white">
            {stats && (
              <>
                <div className={`grid ${showDues ? 'grid-cols-2' : 'grid-cols-1'} gap-3 px-1.5`}>
                  <Link href="/dashboard/reports/overview" className="flex flex-col gap-[3px]">
                    <span className="text-[15px] text-[#B9B9BE]">Sold today</span>
                    <span className="text-2xl font-semibold leading-[1.1] tracking-[-0.02em] tabular-nums text-brand">{rupees(soldToday)}</span>
                  </Link>
                  {showDues && (
                    <Link href="/dashboard/customers" className="flex flex-col gap-[3px]">
                      <span className="text-[15px] text-[#B9B9BE]">To collect</span>
                      <span className="text-2xl font-semibold leading-[1.1] tracking-[-0.02em] tabular-nums">{rupees(stats.pending_payments)}</span>
                    </Link>
                  )}
                </div>
              </>
            )}
            {actions.length > 0 && (
              <div className="grid grid-flow-col auto-cols-fr">
                {actions.map(a => {
                  const Icon = ACTION_ICONS[a.key]
                  return (
                    <Link key={a.key} href={a.href} prefetch={false} className="flex flex-col items-center gap-2 text-[13px] font-medium leading-[1.2] text-center">
                      <span className="grid place-items-center w-14 h-14 rounded-full bg-brand text-brand-contrast"><Icon size={26} /></span>
                      {a.label}
                    </Link>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {phoneGroups.map(g => (
          <TileCard key={g.label} title={g.label}>
            {g.links.map(l => <Tile key={l.key} href={l.href} label={l.label} icon={NAV_ICONS[l.key]} badge={badges[l.key]} />)}
          </TileCard>
        ))}
        <TileCard title="Settings">
          {settings.map(s => <Tile key={s.key} href={`/dashboard/settings?tab=${s.key}`} label={s.label} icon={SETTINGS_ICONS[s.key]} />)}
          <Tile href="/dashboard/account" label="Account" icon={AccountIcon} />
        </TileCard>
      </div>

      {/* ===== Computer ===== */}
      <div className="hidden md:flex flex-col gap-5 leading-[1.35]">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-semibold leading-tight tracking-tight">Today</h1>
            <p className="text-[15px] text-neutral-600 dark:text-neutral-400">{today}</p>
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
            {actions.filter(a => a.key !== 'challan').map(a => {
              const Icon = ACTION_ICONS[a.key]
              return (
                <Link key={a.key} href={a.href} prefetch={false} className="flex items-center gap-2 h-12 px-[22px] rounded-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 font-semibold hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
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
                    <span className="text-[56px] font-semibold leading-none tracking-tighter tabular-nums">{rupees(soldToday)}</span>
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
                <Bars days={days} peak={peak} tall />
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

function Bars({ days, peak, tall }) {
  return (
    <div role="img" aria-label={`Sales, last 9 days: ${days.map(d => `${d.day} ${rupees(d.amount)}`).join(', ')}`} className="grid grid-cols-9 gap-2 items-end">
      {days.map((d, i) => {
        const last = i === days.length - 1
        const max = tall ? 130 : 54
        const h = d.amount > 0 ? Math.max(Math.round(Math.sqrt(d.amount / peak) * max), 8) : 4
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

function TileCard({ title, children }) {
  return (
    <section className="flex flex-col gap-3.5 px-2.5 pt-4 pb-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
      <h2 className="px-2 text-[17px] font-semibold">{title}</h2>
      <div className="grid grid-cols-4 gap-y-4">{children}</div>
    </section>
  )
}

function Tile({ href, label, icon: Icon, badge }) {
  return (
    <Link href={href} prefetch={false} className="relative flex flex-col items-center gap-[7px] px-0.5 text-[13px] font-medium leading-[1.2] text-center">
      <span className="grid place-items-center w-[54px] h-[54px] rounded-[18px] bg-[color-mix(in_srgb,var(--color-brand)_40%,#FAF7FE)] text-[#131315] dark:bg-[color-mix(in_srgb,var(--color-brand)_18%,transparent)] dark:text-neutral-50">
        {Icon && <Icon size={25} strokeWidth={1.7} />}
      </span>
      {badge > 0 && (
        <span className="absolute -top-[5px] left-1/2 ml-[13px] grid place-items-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#B42318] text-white text-[13px] font-semibold tabular-nums">{badge}</span>
      )}
      {label}
    </Link>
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
