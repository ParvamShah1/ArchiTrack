import Link from 'next/link'
import { PERIODS } from './periods'

// Period chips + custom date range. Plain links and a GET form, so it works
// as a server component with no client JS. "Custom" opens the two date
// fields, filled with the dates on screen.
export default function PeriodBar({ basePath, period }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="chips">
        {PERIODS.map(p => (
          <Link
            key={p.key}
            href={p.key === 'custom'
              ? `${basePath}?period=custom&from=${period.from}&to=${period.to}`
              : `${basePath}?period=${p.key}`}
            className="chip"
            aria-current={period.key === p.key ? 'page' : undefined}
          >
            {p.label}
          </Link>
        ))}
      </div>
      {period.key === 'custom' && (
        <form method="get" action={basePath} className="grid grid-cols-2 md:flex md:items-end gap-3">
          <input type="hidden" name="period" value="custom" />
          <div>
            <label htmlFor="period-from" className="field-label">From</label>
            <input id="period-from" type="date" name="from" defaultValue={period.from} required className="field" />
          </div>
          <div>
            <label htmlFor="period-to" className="field-label">To</label>
            <input id="period-to" type="date" name="to" defaultValue={period.to} required className="field" />
          </div>
          <button type="submit" className="btn btn-secondary col-span-2 md:h-[54px]">Apply dates</button>
        </form>
      )}
    </div>
  )
}
