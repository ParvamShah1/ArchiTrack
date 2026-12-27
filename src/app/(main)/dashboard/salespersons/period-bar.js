import Link from 'next/link'
import PeriodSelect from '../reports/overview/period-select'
import { PERIODS } from './periods'

// The period: a drop-down on a phone, tabs on a computer, plus the custom
// date range (a plain GET form). "Custom" opens the two date
// fields, filled with the dates on screen.
export default function PeriodBar({ basePath, period }) {
  const options = PERIODS.map(p => ({
    ...p,
    href: p.key === 'custom'
      ? `${basePath}?period=custom&from=${period.from}&to=${period.to}`
      : `${basePath}?period=${p.key}`,
  }))
  return (
    <div className="flex flex-col gap-3">
      <PeriodSelect value={period.key} options={options} />
      <div className="tabs hidden md:flex">
        {options.map(p => (
          <Link
            key={p.key}
            href={p.href}
            className="tab"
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
