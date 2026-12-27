import Link from 'next/link'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import ScreenHeader from '@/components/ui/screen-header'
import PhoneSearch from '../../reports/overview/phone-search'
import { requirePermissionPage } from '@/lib/permission-guard'
import { getSalespersonDetail } from '@/app/actions/salespersons'
import { formatDate } from '@/lib/utils'
import { Figure, FactRow, Tile } from '../../reports/overview/bits'
import PeriodBar from '../period-bar'
import PeopleList from '../people-list'
import PendingNote from '../pending-note'
import { resolvePeriod, periodQuery, inr } from '../periods'

// One salesperson: numbers for the period, all their sites, and their
// challans in the period. Owner only.
export default async function SalespersonDetailPage({ params, searchParams }) {
  await requirePermissionPage('salespersons.view')

  const { id } = await params
  const period = resolvePeriod(await searchParams)
  const result = await getSalespersonDetail(id, period)
  if (result.error === 'Salesperson not found') notFound()
  if (result.error) {
    return (
      <div>
        <ScreenHeader back="/dashboard/salespersons" title="Salesperson" />
        <p className="status-bad" role="alert">{result.error}</p>
      </div>
    )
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

  const dates = `${formatDate(period.from)} to ${formatDate(period.to)}`

  return (
    <div>
      <ScreenHeader
        back={`/dashboard/salespersons?${periodQuery(period)}`}
        backLabel="All salespersons"
        title={person.name}
        sub={<>{!person.is_active && <>Inactive<span className="hidden md:inline">, </span></>}<span className="hidden md:inline">{dates}</span></>}
      >
        <PhoneSearch />
      </ScreenHeader>

      <div className="lg:grid lg:grid-cols-[minmax(280px,1fr)_minmax(0,2.15fr)] lg:gap-[18px] lg:items-start">
      <div className="hidden lg:block">
        <Suspense fallback={<div className="h-64 rounded-2xl max-md:rounded-[16px] bg-neutral-100 dark:bg-neutral-800 animate-pulse" />}>
          <PeopleList period={period} currentId={person.id} />
        </Suspense>
      </div>
      <div className="min-w-0 flex flex-col gap-4 md:gap-5">
        <Figure label="Sales" value={inr(s.sales)} className="md:hidden" />

        <PeriodBar basePath={`/dashboard/salespersons/${id}`} period={period} />

        <div className="hidden md:flex flex-wrap gap-3.5">
          <Tile label="Sold" value={inr(s.sales)} />
          <Tile label="Challans" value={s.challans} />
          {pending && <Tile label="Still to collect" value={inr(pendingTotal)} bad={pendingTotal > 0} />}
        </div>

        <div className="list-card">
          <FactRow label="Challans" value={s.challans} />
          <FactRow label="Average challan" value={s.challans ? inr(s.sales / s.challans) : '—'} />
          <FactRow label="Customers" value={s.customers} />
          <FactRow label="Sites" value={s.sites} />
          <FactRow label="Collected" value={inr(s.collected)} hint={<span className="hidden md:inline">Payments tied to their challans and sites</span>} />
          <FactRow label="Quotations given" value={s.quotations} />
          <FactRow
            label="Turned into challans"
            value={s.quotations_converted}
            hint={s.quotations ? `${Math.round((s.quotations_converted / s.quotations) * 100)}% of quotations` : ''}
          />
        </div>

        {/* Pending payments, as of today */}
        {pending && (
          <section className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h2 className="section-title">Pending payments, as of today</h2>
              <span className={`tabular-nums ${pendingTotal > 0 ? 'status-bad' : 'font-semibold'}`}>{inr(pendingTotal)}</span>
            </div>
            {pending.length === 0 ? (
              <p className="muted">Nothing pending.</p>
            ) : (
              <div className="list-card">
                {pending.map(r => (
                  <Link key={r.customer_id} href={`/dashboard/customers/${r.customer_id}/payments`} className="row">
                    <span className="flex-1 min-w-0 flex flex-col gap-px">
                      <span className="row-title">{r.customer_name}</span>
                      <span className="row-sub">
                        {r.unpaid_challans} unpaid {r.unpaid_challans === 1 ? 'challan' : 'challans'}{r.oldest_unpaid ? `, oldest ${formatDate(r.oldest_unpaid)}` : ''}
                      </span>
                    </span>
                    <span className="shrink-0 flex flex-col items-end text-right">
                      <span className="row-value">{inr(r.pending)}</span>
                      <span className="text-[15px] max-md:text-[13px] status-bad">due</span>
                    </span>
                  </Link>
                ))}
              </div>
            )}
            <PendingNote />
          </section>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 xl:items-start">
          {/* Sites */}
          <section className="flex flex-col gap-2.5">
            <h2 className="section-title">Sites <span className="tabular-nums">{sites.length}</span>, any date</h2>
            {sites.length === 0 ? (
              <p className="muted">No sites linked yet.</p>
            ) : (
              <div className="list-card">
                {[...groups.values()].flatMap(g => g.sites.map(site => (
                  <Link key={site.id} href={`/dashboard/sites/${site.id}`} className="row">
                    <span className="flex-1 min-w-0 flex flex-col gap-px">
                      <span className="row-title">{site.flat_number ? `${site.flat_number}, ` : ''}{site.address}</span>
                      <span className="row-sub">
                        {g.customer?.name || 'Unknown customer'}
                        {site.salesperson_ids?.length > 1 && `, shared: ${site.salesperson}`}
                      </span>
                    </span>
                  </Link>
                )))}
              </div>
            )}
          </section>

          {/* Challans */}
          <section className="flex flex-col gap-2.5">
            <h2 className="section-title">Challans in this period <span className="tabular-nums">{challans.length}{challans.length === 200 ? '+' : ''}</span></h2>
            {challans.length === 0 ? (
              <p className="muted">No challans in this period.</p>
            ) : (
              <div className="list-card">
                {challans.map(c => (
                  <Link key={c.id} href={`/dashboard/challans/${c.id}`} className="row">
                    <span className="flex-1 min-w-0 flex flex-col gap-px">
                      <span className="row-title">{c.customer_name}</span>
                      <span className="row-sub">
                        <span className="tabular-nums">#{c.challan_number}</span>, {formatDate(c.date)}{c.is_walkin ? ', walk-in' : ''}{c.salesperson_ids?.length > 1 ? `, shared: ${c.salesperson}` : ''}
                      </span>
                    </span>
                    <span className="row-value shrink-0">{inr(c.total_amount)}</span>
                  </Link>
                ))}
              </div>
            )}
            <p className="muted text-[15px] max-md:text-[13px]">Full challan amounts. Shared ones count half in the totals.</p>
          </section>
        </div>
      </div>
      </div>
    </div>
  )
}
