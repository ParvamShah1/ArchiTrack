import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, MapPin } from 'lucide-react'
import { getUserRole } from '@/app/actions/auth'
import { getSalespersonDetail } from '@/app/actions/salespersons'
import { formatDate } from '@/lib/utils'
import PeriodBar from '../period-bar'
import PendingNote from '../pending-note'
import { resolvePeriod, periodQuery, inr } from '../periods'

// One salesperson: numbers for the period, all their sites, and their
// challans in the period. Owner only.
export default async function SalespersonDetailPage({ params, searchParams }) {
  const role = await getUserRole()
  if (role !== 'owner') redirect('/dashboard')

  const { id } = await params
  const period = resolvePeriod(await searchParams)
  const result = await getSalespersonDetail(id, period)
  if (result.error === 'Salesperson not found') notFound()
  if (result.error) {
    return <p className="text-red-600 dark:text-red-400">{result.error}</p>
  }

  const { person, sites, challans, stats, pending } = result
  const pendingTotal = (pending || []).reduce((n, r) => n + r.pending, 0)
  const s = stats || { sales: 0, challans: 0, customers: 0, sites: 0, collected: 0, quotations: 0, quotations_converted: 0 }

  // Sites grouped by customer
  const groups = new Map()
  for (const site of sites) {
    const key = site.customer?.id || 'none'
    if (!groups.has(key)) groups.set(key, { customer: site.customer, sites: [] })
    groups.get(key).sites.push(site)
  }

  return (
    <div>
      <div className="mb-6">
        <Link href={`/dashboard/salespersons?${periodQuery(period)}`}
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white mb-4 transition-colors">
          <ArrowLeft size={20} /> All salespersons
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">
          {person.name}
          {!person.is_active && <span className="ml-2 align-middle text-xs px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-white/5 text-neutral-500">Inactive</span>}
        </h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">{formatDate(period.from)} – {formatDate(period.to)}</p>
      </div>

      <PeriodBar basePath={`/dashboard/salespersons/${id}`} period={period} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <Stat label="Sales" value={inr(s.sales)} sub={`${s.challans} challans`} />
        <Stat label="Avg challan" value={s.challans ? inr(s.sales / s.challans) : '—'} />
        <Stat label="Customers · Sites" value={`${s.customers} · ${s.sites}`} sub="in this period" />
        <Stat label="Collected" value={inr(s.collected)} sub={s.quotations ? `${s.quotations} quotations · ${Math.round((s.quotations_converted / s.quotations) * 100)}% converted` : 'Payments tied to their challans/sites'} />
      </div>

      {/* Pending payments, as of today */}
      {pending && (
        <section className="rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] overflow-hidden mb-6">
          <div className="px-5 py-4 border-b border-neutral-200 dark:border-white/5 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-neutral-900 dark:text-white">Pending payments — as of today</p>
              <p className="text-xs text-neutral-500 mt-0.5">Customers who still owe money on sales by {person.name}.</p>
            </div>
            <p className="text-sm text-neutral-500">Total <span className="font-semibold text-red-600 dark:text-red-400 tabular-nums">{inr(pendingTotal)}</span></p>
          </div>
          {pending.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-neutral-500">Nothing pending.</p>
          ) : (
            <ul className="divide-y divide-neutral-200 dark:divide-white/5">
              {pending.map(r => (
                <li key={r.customer_id}>
                  <Link href={`/dashboard/customers/${r.customer_id}/payments`}
                    className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-neutral-50 dark:hover:bg-white/5">
                    <span className="flex-1 min-w-0">
                      <span className="block font-medium truncate text-neutral-800 dark:text-neutral-200">{r.customer_name}</span>
                      <span className="block text-xs text-neutral-500 mt-0.5">
                        {r.unpaid_challans} unpaid {r.unpaid_challans === 1 ? 'challan' : 'challans'}{r.oldest_unpaid ? ` · oldest ${formatDate(r.oldest_unpaid)}` : ''}
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums">{inr(r.pending)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <PendingNote />
        </section>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Sites */}
        <section className="rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 dark:border-white/5">
            <p className="text-sm font-semibold text-neutral-900 dark:text-white">Sites ({sites.length})</p>
            <p className="text-xs text-neutral-500 mt-0.5">All sites linked to {person.name}, any date.</p>
          </div>
          {sites.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-neutral-500">No sites linked yet.</p>
          ) : (
            <ul className="divide-y divide-neutral-200 dark:divide-white/5">
              {[...groups.values()].map(g => (
                <li key={g.customer?.id || 'none'} className="px-5 py-3">
                  <p className="font-medium text-neutral-900 dark:text-neutral-100">{g.customer?.name || 'Unknown customer'}</p>
                  <ul className="mt-1 space-y-1">
                    {g.sites.map(site => (
                      <li key={site.id}>
                        <Link href={`/dashboard/sites/${site.id}`}
                          className="flex items-start gap-2 text-sm text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white min-h-[32px] py-1">
                          <MapPin size={14} className="flex-shrink-0 mt-0.5" />
                          <span className="min-w-0">
                            {site.flat_number ? `${site.flat_number}, ` : ''}{site.address}
                            {site.salesperson_ids?.length > 1 && (
                              <span className="block text-xs text-neutral-400">Shared: {site.salesperson}</span>
                            )}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Challans */}
        <section className="rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 dark:border-white/5">
            <p className="text-sm font-semibold text-neutral-900 dark:text-white">Challans in this period ({challans.length}{challans.length === 200 ? '+' : ''})</p>
            <p className="text-xs text-neutral-500 mt-0.5">Full challan amounts; shared ones count half in the totals.</p>
          </div>
          {challans.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-neutral-500">No challans in this period.</p>
          ) : (
            <ul className="divide-y divide-neutral-200 dark:divide-white/5">
              {challans.map(c => (
                <li key={c.id}>
                  <Link href={`/dashboard/challans/${c.id}`}
                    className="grid grid-cols-[auto_1fr_auto] items-center gap-3 px-5 py-3 text-sm hover:bg-neutral-50 dark:hover:bg-white/5">
                    <span className="text-neutral-500 tabular-nums">#{c.challan_number}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-neutral-800 dark:text-neutral-200">{c.customer_name}{c.is_walkin ? ' (walk-in)' : ''}</span>
                      <span className="block text-xs text-neutral-500">
                        {formatDate(c.date)}{c.salesperson_ids?.length > 1 ? ` · shared: ${c.salesperson}` : ''}
                      </span>
                    </span>
                    <span className="font-medium tabular-nums">{inr(c.total_amount)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

function Stat({ label, value, sub = '' }) {
  return (
    <div className="rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] p-4 sm:p-5">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-2">{label}</p>
      <p className="text-xl sm:text-2xl font-bold text-neutral-900 dark:text-white truncate">{value}</p>
      {sub && <p className="text-xs mt-1 text-neutral-500">{sub}</p>}
    </div>
  )
}
