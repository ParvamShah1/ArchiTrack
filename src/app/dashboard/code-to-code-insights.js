import Link from 'next/link'
import { getCodeToCodeInsights } from '@/app/actions/code-to-code'

// Streamed from the dashboard page via <Suspense>, like DashboardReports.
// "Panel demand": one figure for panels ordered, then two lists (by category,
// top panels). Every number is quantity ordered, read from order history.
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
    <section className="mt-8 md:mt-10 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-tight">Panel demand</h2>
        <Link href="/dashboard/code-to-code" className="link text-[15px] whitespace-nowrap">
          Order history
        </Link>
      </div>

      {orderCount === 0 ? (
        <div className="card p-5">
          <p className="muted">No panel orders yet. Figures show here after the first order is sent.</p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="hero flex flex-col gap-2">
              <span className="hero-label">Panels ordered</span>
              <span className="hero-value">{fmt(totalQuantity)}</span>
              <span className="hero-label tabular-nums">
                Across {fmt(orderCount)} {orderCount === 1 ? 'order' : 'orders'}
              </span>
            </div>
            <div className="list-card">
              <div className="row">
                <span className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="row-sub">Top category</span>
                  <span className="row-title">{topCategory ? topCategory.name : '—'}</span>
                </span>
                <span className="shrink-0 max-w-[55%] row-sub text-right tabular-nums">
                  {topCategory
                    ? `${fmt(topCategory.quantity)} panels, ${pct(topCategory.share)} of all orders`
                    : 'No panels have a category yet'}
                </span>
              </div>
              <div className="row">
                <span className="flex-1 min-w-0 row-sub">Categories ordered</span>
                <span className="row-value">{fmt(categories.filter(c => !c.isUncategorised).length)}</span>
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
            <CategoryBreakdown categories={categories} />
            <TopPanels panels={topPanels} />
          </div>

          {unresolvedLineItems > 0 && (
            <p className="page-sub">
              {fmt(unresolvedLineItems)} older order {unresolvedLineItems === 1 ? 'line' : 'lines'} reference a
              panel that has since been deleted or renamed, so {unresolvedLineItems === 1 ? 'it is' : 'they are'} counted
              as uncategorised.
            </p>
          )}
        </>
      )}
    </section>
  )
}

function CategoryBreakdown({ categories }) {
  const allUncategorised = categories.every(c => c.isUncategorised)

  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="section-title">By category</h3>

      {allUncategorised && (
        <p className="status-warn text-[15px]">
          No panels have a category yet. Set categories on the{' '}
          <Link href="/dashboard/code-to-code" className="link">Panels</Link> tab to see this split.
        </p>
      )}

      <div className="list-card">
        {categories.map(c => (
          <div key={c.name} className="row">
            <span className="flex-1 min-w-0 flex flex-col gap-px">
              <span className={`row-title ${c.isUncategorised ? 'text-neutral-600 dark:text-neutral-400' : ''}`}>{c.name}</span>
              <span className="row-sub tabular-nums">{pct(c.share)} of panels ordered</span>
            </span>
            <span className="shrink-0 flex flex-col items-end text-right tabular-nums">
              <span className="row-value">{fmt(c.quantity)}</span>
              <span className="row-sub font-semibold">{c.quantity === 1 ? 'panel' : 'panels'}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function TopPanels({ panels }) {
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="section-title">Top panels</h3>

      {panels.length === 0 ? (
        <div className="card p-5">
          <p className="muted">No panels ordered yet.</p>
        </div>
      ) : (
        <div className="list-card">
          {panels.map((p, i) => (
            <div key={`${p.panel_no}-${i}`} className="row">
              <span className="flex-1 min-w-0 flex flex-col gap-px">
                <span className="row-title">{p.panel_no}</span>
                <span className="row-sub">
                  {[p.design_code, p.category].filter(Boolean).join(', ')}
                  {p.missing ? ', deleted' : ''}
                </span>
              </span>
              <span className="shrink-0 flex flex-col items-end text-right tabular-nums">
                <span className="row-value">{fmt(p.quantity)}</span>
                <span className="row-sub font-semibold">ordered</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const fmt = (n) => Number(n || 0).toLocaleString('en-IN')
const pct = (share) => `${(share * 100).toFixed(share < 0.1 ? 1 : 0)}%`

export function CodeToCodeInsightsSkeleton() {
  return (
    <div className="mt-8 md:mt-10 flex flex-col gap-4" aria-hidden="true">
      <div className="h-7 w-40 rounded bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-32 card animate-pulse" />
        <div className="h-32 card animate-pulse" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-64 card animate-pulse" />
        <div className="h-64 card animate-pulse" />
      </div>
    </div>
  )
}
