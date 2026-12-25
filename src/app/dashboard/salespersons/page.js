import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import ScreenHeader from '@/components/ui/screen-header'
import { requirePermissionPage } from '@/lib/permission-guard'
import { getSalespersonStats } from '@/app/actions/salespersons'
import { formatDate } from '@/lib/utils'
import PeriodBar from './period-bar'
import PendingNote from './pending-note'
import { resolvePeriod, periodQuery, inr } from './periods'

// Salesperson-wise statistics (owner only, optional feature 'salespersons').
// Each challan counts for its own salesperson(s); a challan with two people
// gives each half. "Unassigned" = challans with no salesperson linked yet.

const MONTH = (d) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'Asia/Kolkata' })

export default async function SalespersonsPage({ searchParams }) {
  await requirePermissionPage('salespersons.view')

  const period = resolvePeriod(await searchParams)
  const result = await getSalespersonStats(period)

  if (result.error) {
    return (
      <div>
        <ScreenHeader back="/dashboard/reports" title="Salespersons" />
        <p className="status-bad" role="alert">{result.error}</p>
      </div>
    )
  }

  const { stats, monthly, salespersons, unmatched, trendFrom, pending } = result
  const statFor = new Map(stats.map(s => [s.salesperson_id, s]))
  const empty = { sales: 0, challans: 0, customers: 0, sites: 0, collected: 0, quotations: 0, quotations_converted: 0 }

  // Every active salesperson (even with no sales), plus inactive ones that sold
  const rows = salespersons
    .filter(s => s.is_active || statFor.has(s.id))
    .map(s => ({ id: s.id, name: s.name, inactive: !s.is_active, ...empty, ...(statFor.get(s.id) || {}) }))
    .map(r => ({ ...r, sales: Number(r.sales) || 0, collected: Number(r.collected) || 0 }))
    .sort((a, b) => b.sales - a.sales)
  const unassigned = statFor.get(null)
  const totalSales = stats.reduce((n, s) => n + (Number(s.sales) || 0), 0)
  const q = periodQuery(period)

  // Pending payment per salesperson, as of today (see pending-note.js)
  const pendingBy = new Map()
  for (const r of pending || []) {
    const key = r.salesperson_id ?? null
    const cur = pendingBy.get(key) || { amount: 0, customers: 0, oldest: null }
    cur.amount += Number(r.pending) || 0
    cur.customers += 1
    if (r.oldest_unpaid && (!cur.oldest || r.oldest_unpaid < cur.oldest)) cur.oldest = r.oldest_unpaid
    pendingBy.set(key, cur)
  }
  const nameOf = new Map(salespersons.map(sp => [sp.id, sp]))
  const pendingRows = [...pendingBy.entries()]
    .filter(([key]) => key !== null)
    .map(([key, v]) => ({ id: key, name: nameOf.get(key)?.name || 'Removed salesperson', inactive: nameOf.get(key)?.is_active === false, ...v }))
    .sort((a, b) => b.amount - a.amount)
  const pendingUnassigned = pendingBy.get(null)
  const pendingTotal = [...pendingBy.values()].reduce((n, v) => n + v.amount, 0)

  // Month-by-month: last 6 months up to the period end
  const months = []
  {
    const d = new Date(`${trendFrom}T00:00:00Z`)
    const end = new Date(`${period.to}T00:00:00Z`)
    while (d <= end && months.length < 6) {
      months.push(d.toISOString().slice(0, 10))
      d.setUTCMonth(d.getUTCMonth() + 1)
    }
  }
  const monthCell = new Map(monthly.map(m => [`${m.salesperson_id}|${m.month}`, Number(m.sales) || 0]))
  const trendRows = [
    ...rows.filter(r => r.sales > 0 || months.some(mo => monthCell.get(`${r.id}|${mo}`))).slice(0, 10),
    ...(months.some(mo => monthCell.get(`null|${mo}`)) ? [{ id: null, name: 'Unassigned' }] : []),
  ]

  const share = (v) => (totalSales > 0 ? `${((Number(v) / totalSales) * 100).toFixed(1)}%` : '—')
  const withSales = rows.filter(r => r.sales > 0).length
  const SETTINGS = '/dashboard/settings?tab=salespersons'

  return (
    <div>
      <ScreenHeader back="/dashboard/reports" title="Salespersons" sub={`${formatDate(period.from)} to ${formatDate(period.to)}`}>
        <Link href={SETTINGS} className="btn btn-secondary hidden md:inline-flex">Salesperson list</Link>
      </ScreenHeader>

      <div className="flex flex-col gap-5">
        <div className="hero flex flex-col gap-1.5">
          <span className="hero-label">Total sales</span>
          <span className="hero-value">{inr(totalSales)}</span>
        </div>

        <PeriodBar basePath="/dashboard/salespersons" period={period} />

        {unmatched > 0 && (
          <Link href={SETTINGS} className="card flex items-center gap-3 px-4 py-3 min-h-[64px] hover:bg-neutral-50 dark:hover:bg-white/5">
            <span className="flex-1 min-w-0 flex flex-col gap-px">
              <span className="row-title">Match old names</span>
              <span className="row-sub">
                <span className="status-warn tabular-nums">{unmatched.toLocaleString('en-IN')} old records</span> have a typed salesperson name that isn&apos;t matched yet, so they show as Unassigned.
              </span>
            </span>
            <ChevronRight size={20} className="shrink-0 muted" />
          </Link>
        )}

        {salespersons.length === 0 && (
          <p className="muted">
            No salespersons yet. Add them in <Link href={SETTINGS} className="link">Settings, Salespersons</Link>.
          </p>
        )}

        {/* Summary */}
        <div className="list-card md:max-w-xl">
          <Fact label="Top salesperson" value={rows[0]?.sales > 0 ? rows[0].name : '—'} hint={rows[0]?.sales > 0 ? inr(rows[0].sales) : ''} />
          <Fact label="Salespersons with sales" value={withSales} />
          <Fact label="Unassigned sales" value={inr(unassigned?.sales || 0)} hint={`${unassigned?.challans || 0} challans without a salesperson`} />
        </div>

        {/* Leaderboard */}
        <section className="flex flex-col gap-2.5">
          <h2 className="section-title">Leaderboard</h2>

          {rows.length === 0 && !unassigned ? (
            <p className="muted">No sales in this period.</p>
          ) : (
            <>
              {/* Phone: rows */}
              <div className="list-card md:hidden">
                {rows.map((r, i) => (
                  <Link key={r.id} href={`/dashboard/salespersons/${r.id}?${q}`} className="row">
                    <span className="w-6 shrink-0 muted tabular-nums">{i + 1}</span>
                    <span className="flex-1 min-w-0 flex flex-col gap-px">
                      <span className="row-title">{r.name}{r.inactive && <span className="muted font-normal"> (inactive)</span>}</span>
                      <span className="row-sub tabular-nums">{r.challans} challans, {r.customers} customers, {r.sites} sites</span>
                    </span>
                    <span className="shrink-0 flex flex-col items-end text-right">
                      <span className="row-value">{inr(r.sales)}</span>
                      <span className="row-sub tabular-nums">{share(r.sales)}</span>
                    </span>
                    <ChevronRight size={20} className="shrink-0 muted" />
                  </Link>
                ))}
                {unassigned && (
                  <div className="row">
                    <span className="w-6 shrink-0" />
                    <span className="flex-1 min-w-0 flex flex-col gap-px">
                      <span className="row-title muted">Unassigned</span>
                      <span className="row-sub tabular-nums">{unassigned.challans} challans</span>
                    </span>
                    <span className="row-value shrink-0 muted">{inr(unassigned.sales)}</span>
                    <span className="w-5 shrink-0" />
                  </div>
                )}
              </div>

              {/* Computer: table */}
              <div className="card overflow-hidden hidden md:block">
                <div className="overflow-x-auto">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th scope="col">No.</th>
                        <th scope="col">Salesperson</th>
                        <th scope="col" className="num">Sales</th>
                        <th scope="col" className="num">Share</th>
                        <th scope="col" className="num">Challans</th>
                        <th scope="col" className="num">Average challan</th>
                        <th scope="col" className="num">Customers</th>
                        <th scope="col" className="num">Sites</th>
                        <th scope="col" className="num" title="Payments tied to their challans or sites">Collected</th>
                        <th scope="col" className="num" title="Quotations given, and how many turned into challans">Quotations</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => (
                        <tr key={r.id}>
                          <td className="muted">{i + 1}</td>
                          <td>
                            <Link href={`/dashboard/salespersons/${r.id}?${q}`} className="font-semibold hover:underline">{r.name}</Link>
                            {r.inactive && <span className="muted"> (inactive)</span>}
                          </td>
                          <td className="num font-semibold">{inr(r.sales)}</td>
                          <td className="num muted">{share(r.sales)}</td>
                          <td className="num">{r.challans}</td>
                          <td className="num">{r.challans ? inr(r.sales / r.challans) : '—'}</td>
                          <td className="num">{r.customers}</td>
                          <td className="num">{r.sites}</td>
                          <td className="num">{inr(r.collected)}</td>
                          <td className="num">
                            {r.quotations}
                            {r.quotations > 0 && <span className="muted"> · {Math.round((r.quotations_converted / r.quotations) * 100)}%</span>}
                          </td>
                        </tr>
                      ))}
                      {unassigned && (
                        <tr className="muted">
                          <td />
                          <td>Unassigned</td>
                          <td className="num">{inr(unassigned.sales)}</td>
                          <td className="num">{share(unassigned.sales)}</td>
                          <td className="num">{unassigned.challans}</td>
                          <td className="num">{unassigned.challans ? inr(unassigned.sales / unassigned.challans) : '—'}</td>
                          <td className="num">{unassigned.customers}</td>
                          <td className="num">{unassigned.sites}</td>
                          <td className="num">{inr(unassigned.collected)}</td>
                          <td className="num">{unassigned.quotations}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
          <p className="muted text-[15px]">If two people share a challan, each gets half of its amount.</p>
        </section>

        {/* Pending payments, as of today */}
        {pending && (
          <section className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h2 className="section-title">Pending payments, as of today</h2>
              <span className="font-semibold tabular-nums">{inr(pendingTotal)}</span>
            </div>
            {pendingTotal <= 0 ? (
              <p className="muted">No payments pending.</p>
            ) : (
              <div className="list-card">
                {pendingRows.map(r => (
                  <Link key={r.id} href={`/dashboard/salespersons/${r.id}?${q}`} className="row">
                    <span className="flex-1 min-w-0 flex flex-col gap-px">
                      <span className="row-title">{r.name}{r.inactive && <span className="muted font-normal"> (inactive)</span>}</span>
                      <span className="row-sub">
                        {r.customers} {r.customers === 1 ? 'customer' : 'customers'}{r.oldest ? `, oldest unpaid bill ${formatDate(r.oldest)}` : ''}
                      </span>
                    </span>
                    <span className="shrink-0 status-warn tabular-nums text-[17px]">{inr(r.amount)} due</span>
                    <ChevronRight size={20} className="shrink-0 muted" />
                  </Link>
                ))}
                {pendingUnassigned && pendingUnassigned.amount > 0 && (
                  <div className="row">
                    <span className="flex-1 min-w-0 flex flex-col gap-px">
                      <span className="row-title muted">Not assigned</span>
                      <span className="row-sub">
                        {pendingUnassigned.customers} {pendingUnassigned.customers === 1 ? 'customer' : 'customers'}. Challans with no salesperson, and customers with none set.
                      </span>
                    </span>
                    <span className="row-value shrink-0 muted">{inr(pendingUnassigned.amount)}</span>
                    <span className="w-5 shrink-0" />
                  </div>
                )}
              </div>
            )}
            <PendingNote />
          </section>
        )}

        {/* Monthly trend */}
        {trendRows.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <h2 className="section-title">Month by month</h2>
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th scope="col" className="sticky left-0 bg-white dark:bg-neutral-900">Salesperson</th>
                      {months.map(mo => <th key={mo} scope="col" className="num">{MONTH(mo)}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {trendRows.map(r => {
                      const values = months.map(mo => monthCell.get(`${r.id}|${mo}`) || 0)
                      const max = Math.max(...values, 1)
                      return (
                        <tr key={r.id ?? 'unassigned'}>
                          <td className={`whitespace-nowrap sticky left-0 bg-white dark:bg-neutral-900 ${r.id ? 'font-semibold' : 'muted'}`}>{r.name}</td>
                          {values.map((v, i) => (
                            <td key={months[i]} className="num whitespace-nowrap">
                              <span className="block">{v ? inr(v) : '—'}</span>
                              <span className="block h-1.5 mt-1 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                                <span className="block h-full rounded-full bg-neutral-950 dark:bg-neutral-50" style={{ width: `${(v / max) * 100}%` }} />
                              </span>
                            </td>
                          ))}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="muted text-[15px]">Up to the last 6 months of the period.</p>
          </section>
        )}

        <Link href={SETTINGS} className="btn btn-secondary w-full md:hidden">Salesperson list</Link>
      </div>
    </div>
  )
}

// One fact in a list-card: label on the left, figure (and a muted line) on the right
function Fact({ label, value, hint = '' }) {
  return (
    <div className="row">
      <span className="flex-1 min-w-0 row-title">{label}</span>
      <span className="shrink-0 max-w-[55%] flex flex-col items-end text-right">
        <span className="row-value break-words">{value}</span>
        {hint && <span className="row-sub tabular-nums">{hint}</span>}
      </span>
    </div>
  )
}
