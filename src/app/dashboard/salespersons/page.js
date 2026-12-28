import Link from 'next/link'
import { AlertCircle, ChevronRight } from 'lucide-react'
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
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Salespersons</h1>
        <p className="text-red-600 dark:text-red-400 mt-4">{result.error}</p>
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

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Salespersons</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">
          Sales by salesperson · {formatDate(period.from)} – {formatDate(period.to)}
        </p>
      </div>

      <PeriodBar basePath="/dashboard/salespersons" period={period} />

      {unmatched > 0 && (
        <Link href="/dashboard/settings?tab=salespersons"
          className="flex items-start gap-3 mb-6 p-4 rounded-2xl border border-amber-200 dark:border-amber-500/20 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/15 transition-colors">
          <AlertCircle size={20} className="flex-shrink-0 mt-0.5" />
          <span className="text-sm">
            <span className="font-semibold">{unmatched.toLocaleString('en-IN')} old records</span> have a typed salesperson name that isn&apos;t matched yet, so they show as Unassigned.
            <span className="font-semibold underline ml-1">Match them now →</span>
          </span>
        </Link>
      )}

      {salespersons.length === 0 && (
        <p className="mb-6 text-sm text-neutral-600 dark:text-neutral-400">
          No salespersons yet. Add them in <Link href="/dashboard/settings?tab=salespersons" className="underline">Settings → Salespersons</Link>.
        </p>
      )}

      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <Stat label="Total sales" value={inr(totalSales)} />
        <Stat label="Top salesperson" value={rows[0]?.sales > 0 ? rows[0].name : '—'} sub={rows[0]?.sales > 0 ? inr(rows[0].sales) : ''} />
        <Stat label="Salespersons with sales" value={rows.filter(r => r.sales > 0).length} />
        <Stat label="Unassigned sales" value={inr(unassigned?.sales || 0)} sub={`${unassigned?.challans || 0} challans`} />
      </div>

      {/* Leaderboard */}
      <div className="rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] overflow-hidden mb-6">
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-white/5">
          <p className="text-sm font-semibold text-neutral-900 dark:text-white">Leaderboard</p>
          <p className="text-xs text-neutral-500 mt-0.5">Open a name to see their sites, challans, quotations and pending payments. A challan with two salespersons gives each half of its amount.</p>
        </div>

        {/* Phone: cards */}
        <ul className="md:hidden divide-y divide-neutral-200 dark:divide-white/5">
          {rows.map((r, i) => (
            <li key={r.id}>
              <Link href={`/dashboard/salespersons/${r.id}?${q}`} className="flex items-center gap-3 px-5 py-4 hover:bg-neutral-50 dark:hover:bg-white/5">
                <span className="w-6 text-sm text-neutral-400 tabular-nums">{i + 1}</span>
                <span className="flex-1 min-w-0">
                  <span className="block font-medium truncate">{r.name}{r.inactive && <span className="text-xs text-neutral-400"> (inactive)</span>}</span>
                  <span className="block text-xs text-neutral-500 mt-0.5">
                    {r.challans} challans · {r.customers} customers · {r.sites} sites
                  </span>
                </span>
                <span className="text-right">
                  <span className="block font-semibold tabular-nums">{inr(r.sales)}</span>
                  <span className="block text-xs text-neutral-500">{totalSales > 0 ? `${((r.sales / totalSales) * 100).toFixed(1)}%` : '—'}</span>
                </span>
                <ChevronRight size={16} className="text-neutral-400" />
              </Link>
            </li>
          ))}
          {unassigned && (
            <li className="flex items-center gap-3 px-5 py-4 text-neutral-500">
              <span className="w-6" />
              <span className="flex-1">Unassigned <span className="block text-xs">{unassigned.challans} challans</span></span>
              <span className="font-semibold tabular-nums">{inr(unassigned.sales)}</span>
            </li>
          )}
        </ul>

        {/* Desktop: table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 dark:bg-white/[0.02] text-neutral-500 text-xs uppercase tracking-wider">
              <tr>
                <th className="text-left font-medium px-5 py-3">#</th>
                <th className="text-left font-medium px-3 py-3">Salesperson</th>
                <th className="text-right font-medium px-3 py-3">Sales</th>
                <th className="text-right font-medium px-3 py-3">Share</th>
                <th className="text-right font-medium px-3 py-3">Challans</th>
                <th className="text-right font-medium px-3 py-3">Avg challan</th>
                <th className="text-right font-medium px-3 py-3">Customers</th>
                <th className="text-right font-medium px-3 py-3">Sites</th>
                <th className="text-right font-medium px-3 py-3" title="Payments tied to their challans or sites">Collected</th>
                <th className="text-right font-medium px-5 py-3" title="Quotations given · converted to challan">Quotations</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-white/5">
              {rows.map((r, i) => (
                <tr key={r.id} className="group hover:bg-neutral-50 dark:hover:bg-white/[0.03]">
                  <td className="px-5 py-3 text-neutral-400 tabular-nums">{i + 1}</td>
                  <td className="px-3 py-3">
                    <Link href={`/dashboard/salespersons/${r.id}?${q}`}
                      className="inline-flex items-center gap-1 -my-2 py-2 font-medium underline decoration-neutral-400 dark:decoration-neutral-500 underline-offset-4 hover:decoration-current">
                      {r.name}
                      <ChevronRight size={16} className="flex-shrink-0 text-neutral-400 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                    {r.inactive && <span className="text-xs text-neutral-400"> (inactive)</span>}
                  </td>
                  <td className="px-3 py-3 text-right font-semibold tabular-nums">{inr(r.sales)}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-neutral-500">{totalSales > 0 ? `${((r.sales / totalSales) * 100).toFixed(1)}%` : '—'}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{r.challans}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{r.challans ? inr(r.sales / r.challans) : '—'}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{r.customers}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{r.sites}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{inr(r.collected)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">
                    {r.quotations}
                    {r.quotations > 0 && <span className="text-neutral-500"> · {Math.round((r.quotations_converted / r.quotations) * 100)}%</span>}
                  </td>
                </tr>
              ))}
              {unassigned && (
                <tr className="text-neutral-500">
                  <td className="px-5 py-3" />
                  <td className="px-3 py-3 italic">Unassigned</td>
                  <td className="px-3 py-3 text-right tabular-nums">{inr(unassigned.sales)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{totalSales > 0 ? `${((Number(unassigned.sales) / totalSales) * 100).toFixed(1)}%` : '—'}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{unassigned.challans}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{unassigned.challans ? inr(unassigned.sales / unassigned.challans) : '—'}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{unassigned.customers}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{unassigned.sites}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{inr(unassigned.collected)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{unassigned.quotations}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && !unassigned && (
          <p className="px-5 py-8 text-center text-sm text-neutral-500">No sales in this period.</p>
        )}
      </div>

      {/* Pending payments, as of today */}
      {pending && (
        <div className="rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] overflow-hidden mb-6">
          <div className="px-5 py-4 border-b border-neutral-200 dark:border-white/5 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-neutral-900 dark:text-white">Pending payments — as of today</p>
              <p className="text-xs text-neutral-500 mt-0.5">Money customers still owe, by the salesperson who made the sale.</p>
            </div>
            <p className="text-sm text-neutral-500">Total <span className="font-semibold text-neutral-900 dark:text-white tabular-nums">{inr(pendingTotal)}</span></p>
          </div>
          {pendingTotal <= 0 ? (
            <p className="px-5 py-8 text-center text-sm text-neutral-500">No payments pending.</p>
          ) : (
            <ul className="divide-y divide-neutral-200 dark:divide-white/5">
              {pendingRows.map(r => (
                <li key={r.id}>
                  <Link href={`/dashboard/salespersons/${r.id}?${q}`} className="flex items-center gap-3 px-5 py-3 hover:bg-neutral-50 dark:hover:bg-white/5">
                    <span className="flex-1 min-w-0">
                      <span className="block font-medium truncate">{r.name}{r.inactive && <span className="text-xs text-neutral-400"> (inactive)</span>}</span>
                      <span className="block text-xs text-neutral-500 mt-0.5">
                        {r.customers} {r.customers === 1 ? 'customer' : 'customers'}{r.oldest ? ` · oldest unpaid bill ${formatDate(r.oldest)}` : ''}
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums text-red-600 dark:text-red-400">{inr(r.amount)}</span>
                    <ChevronRight size={16} className="text-neutral-400" />
                  </Link>
                </li>
              ))}
              {pendingUnassigned && pendingUnassigned.amount > 0 && (
                <li className="flex items-center gap-3 px-5 py-3 text-neutral-500">
                  <span className="flex-1 min-w-0">
                    <span className="block italic">Not assigned</span>
                    <span className="block text-xs mt-0.5">
                      {pendingUnassigned.customers} {pendingUnassigned.customers === 1 ? 'customer' : 'customers'} · challans with no salesperson, and customers with none set
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">{inr(pendingUnassigned.amount)}</span>
                  <span className="w-4" />
                </li>
              )}
            </ul>
          )}
          <PendingNote />
        </div>
      )}

      {/* Monthly trend */}
      {trendRows.length > 0 && (
        <div className="rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 dark:border-white/5">
            <p className="text-sm font-semibold text-neutral-900 dark:text-white">Month by month</p>
            <p className="text-xs text-neutral-500 mt-0.5">Sales in each month (up to the last 6 months of the period).</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-neutral-50 dark:bg-white/[0.02] text-neutral-500 text-xs uppercase tracking-wider">
                <tr>
                  <th className="text-left font-medium px-5 py-3 sticky left-0 bg-neutral-50 dark:bg-[#1d1d20]">Salesperson</th>
                  {months.map(mo => <th key={mo} className="text-right font-medium px-3 py-3 whitespace-nowrap">{MONTH(mo)}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-white/5">
                {trendRows.map(r => {
                  const values = months.map(mo => monthCell.get(`${r.id}|${mo}`) || 0)
                  const max = Math.max(...values, 1)
                  return (
                    <tr key={r.id ?? 'unassigned'}>
                      <td className={`px-5 py-3 whitespace-nowrap sticky left-0 bg-white dark:bg-[#1a1a1d] ${r.id ? 'font-medium' : 'italic text-neutral-500'}`}>{r.name}</td>
                      {values.map((v, i) => (
                        <td key={months[i]} className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                          <span className="block">{v ? inr(v) : '—'}</span>
                          <span className="block h-1 mt-1 rounded-full bg-neutral-100 dark:bg-white/5 overflow-hidden">
                            <span className="block h-full bg-brand" style={{ width: `${(v / max) * 100}%` }} />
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
      )}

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
