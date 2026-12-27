import Link from 'next/link'
import { getSalespersonStats } from '@/app/actions/salespersons'
import { periodQuery, inr } from './periods'

// Computer only: the salespersons beside the one that is open, best seller
// first, so another one is a click away.
export default async function PeopleList({ period, currentId }) {
  const result = await getSalespersonStats(period)
  if (result.error) return null

  const statFor = new Map(result.stats.map(s => [s.salesperson_id, s]))
  const rows = result.salespersons
    .filter(s => s.is_active || statFor.has(s.id) || s.id === currentId)
    .map(s => ({ id: s.id, name: s.name, sales: Number(statFor.get(s.id)?.sales) || 0, challans: statFor.get(s.id)?.challans || 0 }))
    .sort((a, b) => b.sales - a.sales)

  return (
    <nav aria-label="Salespersons" className="card px-2.5 pb-2.5">
      <h2 className="flex items-center min-h-[56px] max-md:min-h-[52px] px-2.5 text-[17px] max-md:text-[15px] font-semibold">{period.label}</h2>
      <div className="flex flex-col gap-0.5">
        {rows.map(r => {
          const on = r.id === currentId
          return (
            <Link
              key={r.id}
              href={`/dashboard/salespersons/${r.id}?${periodQuery(period)}`}
              aria-current={on ? 'page' : undefined}
              className={`flex items-center justify-between gap-3 min-h-[62px] max-md:min-h-[54px] px-3 rounded-[14px] max-md:rounded-[12px] ${on ? 'bg-[#EFF9CB] dark:bg-white/10' : 'hover:bg-neutral-50 dark:hover:bg-white/5'}`}
            >
              <span className="min-w-0 flex flex-col">
                <span className="font-semibold break-words">{r.name}</span>
                <span className="row-sub tabular-nums">{r.challans} {Number(r.challans) === 1 ? 'challan' : 'challans'}</span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums">{inr(r.sales)}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
