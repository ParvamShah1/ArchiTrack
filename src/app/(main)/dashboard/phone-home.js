import { Suspense } from 'react'
import Link from 'next/link'
import { getRecentCustomers } from '@/app/actions/dashboard'
import { quickActions } from '@/lib/nav'
import { isFeatureEnabled } from '@/lib/features'
import { customerPlace } from '@/lib/customer-address'
import { formatPhone } from '@/lib/utils'
import { NAV_ICONS, LayersIcon, ReceiptIcon, RupeeIcon, SearchIcon } from '@/components/ui/hub'

const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`
const surface = 'rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800'
const button = 'inline-flex items-center rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 font-semibold'
const heading = 'min-h-[24px] flex items-center text-sm font-medium text-neutral-600 dark:text-neutral-400'
const pulse = 'animate-pulse bg-neutral-100 dark:bg-neutral-800'

/**
 * Home on a phone: "Who is it for?". Most work starts with a customer, so the
 * latest ones come first, each with a button that starts their challan. Then
 * other jobs, what is waiting, and today's money. `figures` holds promises, so
 * the frame shows at once and each part fills in when its numbers arrive.
 */
export default function PhoneHome({ tenant, permissions, tabs, figures }) {
  const has = (key) => tabs.some(t => t.links.some(l => l.key === key))
  const actions = quickActions(tenant, permissions)
  const action = (key) => actions.find(a => a.key === key)
  const customersOn = has('customers')
  const canAdd = isFeatureEnabled(tenant, 'customers') && permissions['customers.create']
  const walkin = action('walkin')
  const canBill = !!action('challan')
  const canLedger = customersOn && permissions['customers.ledger']

  const others = [
    has('inventory') && { label: 'Check stock', href: '/dashboard/inventory', icon: LayersIcon },
    action('quotation') && { label: 'New quotation', href: action('quotation').href, icon: ReceiptIcon },
    action('payment') && { label: 'Take payment', href: action('payment').href, icon: RupeeIcon },
    has('returns') && { label: 'Goods return', href: '/dashboard/challans/returns', icon: NAV_ICONS.returns },
  ].filter(Boolean)
  const waiting = [
    has('pending') && { label: 'Pending items', href: '/dashboard/challans/pending', count: figures.pending },
    has('unsigned') && { label: 'Not signed', href: '/dashboard/challans?filter=unsigned', count: figures.unsigned },
    has('stock-alerts') && { label: 'Low stock', href: '/dashboard/inventory/stock-alerts', count: figures.lowStock },
    has('purchase-orders') && { label: 'Orders due', href: '/dashboard/purchases/orders', count: figures.ordersDue },
  ].filter(Boolean)
  const money = [
    permissions['dashboard.view'] && isFeatureEnabled(tenant, 'challans') && { label: 'Sold today', href: '/dashboard/reports/overview', amount: figures.soldToday },
    canLedger && { label: 'To collect', href: '/dashboard/customers', amount: figures.toCollect },
  ].filter(Boolean)

  return (
    <div className="md:hidden flex flex-col gap-3.5 -mx-1 mt-[calc(6px+env(safe-area-inset-top)-max(1.5rem,env(safe-area-inset-top)))] text-sm leading-[1.35]">
      <header className="flex items-center gap-[9px] min-h-[44px]">
        <span className="grid place-items-center shrink-0 w-[30px] h-[30px] rounded-[9px] overflow-hidden bg-[#131315]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={tenant?.logo_url || '/architrack-mark.png'} alt="" className={tenant?.logo_url ? 'w-full h-full object-cover' : 'w-[18px] h-[18px] object-contain'} />
        </span>
        <p className="flex-1 min-w-0 text-[15px] font-semibold truncate">{tenant?.name || 'ArchiTrack'}</p>
        <Link href="/dashboard/all" prefetch={false} className={`${button} relative shrink-0 gap-1.5 h-10 px-3 after:absolute after:-inset-y-1 after:inset-x-0`}>
          <NAV_ICONS.overview size={18} /> All options
        </Link>
      </header>

      {(customersOn || walkin || canAdd) && (
        <>
          <div className="flex flex-col gap-2.5 pt-1">
            <h1 className="text-2xl font-semibold leading-[1.2] tracking-[-0.02em]">Who is it for?</h1>
            {customersOn && (
              <Link href="/dashboard/search" className={`${button} gap-2.5 h-12 px-3.5 text-[15px] !font-normal text-neutral-600 dark:text-neutral-400`}>
                <SearchIcon size={20} /> Customer name or phone
              </Link>
            )}
          </div>

          <div className={`${surface} flex flex-col px-3.5 divide-y divide-neutral-100 dark:divide-neutral-800`}>
            {walkin && (
              <PersonRow initials="W" name="Walk-in customer" hint="No name needed" href={walkin.href}
                start={{ href: walkin.href, label: 'Receipt', about: 'New walk-in receipt' }} />
            )}
            {customersOn && (
              <Suspense fallback={[0, 1, 2, 3].map(i => <RowLoading key={i} />)}>
                <RecentCustomers canLedger={canLedger} canBill={canBill} />
              </Suspense>
            )}
            {(canAdd || customersOn) && (
              <div className="flex justify-between gap-4 font-semibold">
                {canAdd ? <Link href="/dashboard/customers/new" prefetch={false} className="flex items-center h-[46px]">+ New customer</Link> : <span />}
                {customersOn && <Link href="/dashboard/customers" prefetch={false} className="flex items-center h-[46px]">All customers</Link>}
              </div>
            )}
          </div>
        </>
      )}

      {others.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className={heading}>Or do something else</h2>
          <div className="grid grid-cols-2 gap-2">
            {others.map(({ label, href, icon: Icon }) => (
              <Link key={label} href={href} prefetch={false} className={`${button} gap-[9px] min-h-[48px] px-3`}>
                <Icon size={20} /> {label}
              </Link>
            ))}
          </div>
        </section>
      )}

      {waiting.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className={heading}>Waiting for you</h2>
          <div className={`${surface} grid grid-flow-col auto-cols-fr`}>
            {waiting.map(w => (
              <Link key={w.label} href={w.href} prefetch={false} className="flex flex-col items-center gap-px min-h-[62px] px-0.5 py-[9px] text-center">
                <span className="text-xl font-semibold leading-[1.2] tabular-nums">
                  <Suspense fallback={<span className={`inline-block w-5 h-4 rounded ${pulse}`} />}><Count of={w.count} /></Suspense>
                </span>
                <span className="text-xs leading-[1.2] text-neutral-600 dark:text-neutral-400">{w.label}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {money.length > 0 && (
        <div className={`${surface} grid grid-flow-col auto-cols-fr divide-x divide-neutral-100 dark:divide-neutral-800`}>
          {money.map(m => (
            <Link key={m.label} href={m.href} prefetch={false} className="flex flex-col gap-0.5 min-h-[60px] px-3.5 py-[11px]">
              <span className="text-[13px] text-neutral-600 dark:text-neutral-400">{m.label}</span>
              <span className="text-lg font-semibold leading-[1.35] tabular-nums">
                <Suspense fallback={<span className={`inline-block w-20 h-4 rounded ${pulse}`} />}><Amount of={m.amount} /></Suspense>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

async function Count({ of }) {
  return ((await of) || 0).toLocaleString('en-IN')
}

async function Amount({ of }) {
  return rupees(await of)
}

async function RecentCustomers({ canLedger, canBill }) {
  const customers = await getRecentCustomers()
  return customers.map(c => {
    const due = canLedger ? Math.round(c.pending) : 0
    const hint = !canLedger ? (customerPlace(c) || formatPhone(c.phone))
      : due > 0 ? `${rupees(due)} to collect`
      : due < 0 ? `${rupees(-due)} paid in advance`
      : 'Nothing to collect'
    return (
      <PersonRow
        key={c.id}
        initials={initials(c.name)}
        name={c.name}
        hint={hint}
        owes={due > 0}
        href={canLedger ? `/dashboard/customers/${c.id}/payments` : `/dashboard/customers?q=${encodeURIComponent(c.name)}`}
        start={canBill ? { href: `/dashboard/challans/create?customer=${c.id}`, label: 'Challan', about: `New challan for ${c.name}` } : null}
      />
    )
  })
}

// "Sharma Interiors" is SI
const initials = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map(w => [...w][0] || '').join('').toUpperCase()

function PersonRow({ initials, name, hint, owes = false, href, start }) {
  return (
    <div className="flex items-center gap-2.5">
      <Link href={href} prefetch={false} className="flex-1 min-w-0 flex items-center gap-[11px] min-h-[60px] py-2">
        <span aria-hidden="true" className="grid place-items-center shrink-0 w-[38px] h-[38px] rounded-xl bg-[#F1F1EC] dark:bg-white/10 font-semibold">{initials}</span>
        <span className="min-w-0 flex flex-col">
          <span className="text-[15px] font-semibold leading-tight break-words line-clamp-2">{name}</span>
          {hint && <span className={`text-[13px] ${owes ? 'text-[#B42318] dark:text-[#FF8A7A]' : 'text-neutral-600 dark:text-neutral-400'}`}>{hint}</span>}
        </span>
      </Link>
      {start && (
        <Link href={start.href} prefetch={false} aria-label={start.about} className="inline-flex items-center shrink-0 h-11 px-[13px] rounded-xl bg-brand hover:bg-brand-dark text-brand-contrast font-semibold transition-colors">{start.label}</Link>
      )}
    </div>
  )
}

function RowLoading() {
  return (
    <div className="flex items-center gap-[11px] min-h-[60px]" aria-hidden="true">
      <span className={`w-[38px] h-[38px] rounded-xl ${pulse}`} />
      <span className={`w-36 h-4 rounded ${pulse}`} />
    </div>
  )
}
