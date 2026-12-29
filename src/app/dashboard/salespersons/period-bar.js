import Link from 'next/link'
import { PERIODS } from './periods'

// Period chips + custom date range. Plain links and a GET form, so it works
// as a server component with no client JS.
export default function PeriodBar({ basePath, period }) {
  return (
    <div className="flex flex-col gap-3 mb-6">
      <div className="flex flex-wrap gap-2">
        {PERIODS.filter(p => p.key !== 'custom').map(p => (
          <Link
            key={p.key}
            href={`${basePath}?period=${p.key}`}
            className={`inline-flex items-center px-4 min-h-[40px] rounded-full text-sm font-medium border transition-colors ${
              period.key === p.key
                ? 'bg-brand text-brand-contrast border-brand'
                : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5'
            }`}
          >
            {p.label}
          </Link>
        ))}
      </div>
      <form method="get" action={basePath} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="period" value="custom" />
        <label className="text-xs text-neutral-500 dark:text-neutral-400">
          From
          <input type="date" name="from" defaultValue={period.from} required
            className="block mt-1 px-3 py-2 text-base sm:text-sm bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg" />
        </label>
        <label className="text-xs text-neutral-500 dark:text-neutral-400">
          To
          <input type="date" name="to" defaultValue={period.to} required
            className="block mt-1 px-3 py-2 text-base sm:text-sm bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg" />
        </label>
        <button type="submit"
          className={`px-4 min-h-[40px] rounded-lg text-sm font-medium border ${
            period.key === 'custom'
              ? 'bg-brand text-brand-contrast border-brand'
              : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-white/5'
          }`}>
          Apply dates
        </button>
      </form>
    </div>
  )
}
