import Link from 'next/link'
import { getCodeToCodeInsights } from '@/app/actions/code-to-code'

// Streamed from the dashboard page via <Suspense>, like DashboardReports.
//
// A note on the visual encoding: every bar measures the same thing (quantity
// ordered), so this is one series, not eight. It gets one hue — the tenant brand
// colour — with the row label carrying identity. Colouring each category
// separately would imply a categorical scale that means nothing here, and would
// repaint rows whenever the ranking changed.
export default async function CodeToCodeInsights() {
  const insights = await getCodeToCodeInsights()
  if (!insights) return null

  const {
    orderCount,
    totalQuantity,
    categories,
    topCategory,
    topPanels,
    unresolvedLineItems,
  } = insights

  return (
    <div className="mt-12 sm:mt-14">
      <div className="mb-5 sm:mb-6 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-neutral-900 dark:text-white">
            Code to Code Insights
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Panel demand by category, from order history.
          </p>
        </div>
        <Link
          href="/dashboard/code-to-code"
          className="text-xs text-brand hover:opacity-80 transition-opacity whitespace-nowrap"
        >
          View orders
        </Link>
      </div>

      {orderCount === 0 ? (
        <div className="rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] p-10 text-center">
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            No Code to Code orders yet. Insights appear once you send your first order.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
            <Tile
              label="Top Category"
              value={topCategory ? topCategory.name : '—'}
              sub={
                topCategory
                  ? `${fmt(topCategory.quantity)} panels · ${pct(topCategory.share)} of all orders`
                  : 'No panels categorised yet'
              }
              emphasis
            />
            <Tile label="Panels Ordered" value={fmt(totalQuantity)} sub={`Across ${fmt(orderCount)} orders`} />
            <Tile label="Categories Ordered" value={fmt(categories.filter(c => !c.isUncategorised).length)} sub="With at least one panel ordered" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <CategoryBreakdown categories={categories} />
            <TopPanels panels={topPanels} />
          </div>

          {unresolvedLineItems > 0 && (
            <p className="text-xs text-neutral-500 dark:text-neutral-500 mt-3">
              {fmt(unresolvedLineItems)} older order {unresolvedLineItems === 1 ? 'line' : 'lines'} reference a
              panel that has since been deleted or renamed, so {unresolvedLineItems === 1 ? 'it is' : 'they are'} counted
              as uncategorised.
            </p>
          )}
        </>
      )}
    </div>
  )
}

function CategoryBreakdown({ categories }) {
  const max = Math.max(...categories.map(c => c.quantity), 1)
  const allUncategorised = categories.every(c => c.isUncategorised)

  return (
    <div className="rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] p-5 sm:p-6">
      <p className="text-sm font-semibold text-neutral-900 dark:text-white mb-5">Panels Ordered by Category</p>

      {allUncategorised && (
        <div className="mb-5 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-4 py-3">
          <p className="text-xs text-amber-700 dark:text-amber-400">
            No panels have a category yet. Assign categories on the{' '}
            <Link href="/dashboard/code-to-code" className="underline">Panels</Link> tab and this breaks down properly.
          </p>
        </div>
      )}

      <ul className="space-y-3.5">
        {categories.map(c => (
          <li key={c.name}>
            <div className="flex items-baseline justify-between gap-3 mb-1.5">
              <span
                className={`text-sm truncate ${
                  c.isUncategorised
                    ? 'text-neutral-500 dark:text-neutral-500 italic'
                    : 'text-neutral-700 dark:text-neutral-300'
                }`}
              >
                {c.name}
              </span>
              <span className="text-sm tabular-nums text-neutral-900 dark:text-white font-medium shrink-0">
                {fmt(c.quantity)}
                <span className="text-neutral-500 dark:text-neutral-500 font-normal ml-2">{pct(c.share)}</span>
              </span>
            </div>
            {/* Track + fill; rounded data-end, width proportional to the leader. */}
            <div className="h-2 w-full rounded-full bg-neutral-100 dark:bg-white/5 overflow-hidden">
              <div
                className={`h-full rounded-full ${c.isUncategorised ? 'bg-neutral-300 dark:bg-neutral-700' : 'bg-brand'}`}
                style={{ width: `${Math.max((c.quantity / max) * 100, 2)}%` }}
                title={`${c.name}: ${fmt(c.quantity)} panels (${pct(c.share)})`}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

function TopPanels({ panels }) {
  return (
    <div className="rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] p-5 sm:p-6">
      <p className="text-sm font-semibold text-neutral-900 dark:text-white mb-5">Top 10 Selling Panels</p>

      {panels.length === 0 ? (
        <p className="text-sm text-neutral-500 py-6 text-center">No panels ordered yet</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-neutral-500">
                <th className="pb-2 font-semibold w-6">#</th>
                <th className="pb-2 font-semibold">Design Code</th>
                <th className="pb-2 font-semibold">Category</th>
                <th className="pb-2 font-semibold text-right">Qty</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-white/5">
              {panels.map((p, i) => (
                <tr key={`${p.panel_no}-${i}`}>
                  <td className="py-2.5 text-neutral-500 tabular-nums">{i + 1}</td>
                  <td className="py-2.5">
                    <span className="text-neutral-900 dark:text-white font-medium">{p.design_code}</span>
                    <span className="block text-xs text-neutral-500">
                      Panel {p.panel_no}
                      {p.missing ? ' · deleted' : ''}
                    </span>
                  </td>
                  <td className="py-2.5 text-neutral-600 dark:text-neutral-400 truncate max-w-[10rem]">
                    {p.category}
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-neutral-900 dark:text-white font-medium">
                    {fmt(p.quantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Tile({ label, value, sub, emphasis = false }) {
  return (
    <div className="rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] p-5">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-2">{label}</p>
      <p
        className={`font-bold text-neutral-900 dark:text-white ${
          emphasis ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
        }`}
      >
        {value}
      </p>
      <p className="text-xs mt-2 text-neutral-400">{sub}</p>
    </div>
  )
}

const fmt = (n) => Number(n || 0).toLocaleString('en-IN')
const pct = (share) => `${(share * 100).toFixed(share < 0.1 ? 1 : 0)}%`

export function CodeToCodeInsightsSkeleton() {
  return (
    <div className="mt-12 sm:mt-14">
      <div className="mb-5 sm:mb-6">
        <div className="h-7 w-52 bg-neutral-200 dark:bg-neutral-700 rounded animate-pulse" />
        <div className="h-4 w-64 bg-neutral-100 dark:bg-neutral-800 rounded mt-2 animate-pulse" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
        {[0, 1, 2].map(i => (
          <div key={i} className="h-28 rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] animate-pulse" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="h-64 rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] animate-pulse" />
        <div className="h-64 rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] animate-pulse" />
      </div>
    </div>
  )
}
