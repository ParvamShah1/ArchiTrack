import Link from 'next/link'

/** Switches between the two ledgers of a party and keeps the period and site that are picked. */
export default function BookTabs({ path, query, active = 'operations', names = ['Operations', 'Accounting'] }) {
  const href = (book) => {
    const params = new URLSearchParams()
    for (const key of ['filter', 'year', 'startDate', 'endDate', 'site', 'sitewise']) {
      if (typeof query?.[key] === 'string') params.set(key, query[key])
    }
    if (book === 'accounting') params.set('book', book)
    const search = params.toString()
    return `${path}${search ? `?${search}` : ''}`
  }
  return (
    <nav aria-label="Ledger" className="mb-6 grid grid-cols-2 sm:inline-grid sm:min-w-[320px] gap-1 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
      {[['operations', names[0]], ['accounting', names[1]]].map(([book, label]) => (
        <Link
          key={book}
          href={href(book)}
          aria-current={active === book ? 'page' : undefined}
          className={`px-4 py-2.5 rounded-lg text-center text-sm font-medium transition-colors ${
            active === book ? 'bg-brand text-brand-contrast shadow-sm' : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
          }`}
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}
