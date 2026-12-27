'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Search, ChevronRight, X } from 'lucide-react'
import { formatQty } from '@/lib/stock-levels'
import { formatDate } from '@/lib/utils'
import Modal from '@/components/modal'
import { getItemLastSales, getItemLastPurchases } from '@/app/actions/item-sales'

const MAX_RESULTS = 50

/**
 * Master search on the Inventory page: finds any stock item across all product
 * types and companies, by its real name or any of its other names (Item names).
 * `items`: [{ key, name, aliases: string[], slug, companyId, ids, total, byWarehouse: [[name, qty]] }]
 * (one per product, totals over all warehouses). A result opens its product
 * type with the company selected. On desktop each result also has "Last sold to":
 * the customers this item last went to, and (with `showLastPurchased`) "Last
 * purchased": the suppliers it last came from. `header` sits above the box on a
 * phone and beside it on a computer, with `actions` after the box; `onOpen` hears which result was clicked.
 */
export default function InventorySearch({ items, multiWarehouse = false, showLastPurchased = false, header = null, actions = null, onOpen }) {
  const [query, setQuery] = useState('')
  const [history, setHistory] = useState(null) // { kind: 'sold' | 'purchased', name, rows | null, error }

  async function openHistory(item, kind) {
    setHistory({ kind, name: item.name, rows: null })
    const r = await (kind === 'purchased' ? getItemLastPurchases : getItemLastSales)(item.ids)
    setHistory(h => (h && h.name === item.name && h.kind === kind ? { kind, name: item.name, rows: r.data || [], error: r.error } : h))
  }

  // Each item is searchable by its real name and by every other name (Item names)
  const indexed = useMemo(
    () => items.map(i => {
      const names = [i.name, ...(i.aliases || [])].map(n => {
        const lower = n.toLowerCase()
        return { text: n, lower, tight: lower.replace(/\s+/g, '') }
      })
      return { ...i, names, all: names.map(n => n.lower).join('\n') }
    }),
    [items]
  )

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const loose = query.replace(/\s+/g, '').toLowerCase()
  const matches = useMemo(() => {
    if (!words.length) return []
    const hit = n => words.every(w => n.lower.includes(w)) || n.tight.includes(loose)
    return indexed
      .filter(i => words.every(w => i.all.includes(w)) || i.names.some(hit))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indexed, query])
  const shown = matches.slice(0, MAX_RESULTS)

  return (
    <div>
      <div className="md:flex md:flex-wrap md:items-center md:gap-2.5">
        <div className="md:mr-auto">{header}</div>
        {items.length > 0 && (
          <label className="search md:w-[260px]">
            <Search size={21} strokeWidth={1.8} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search stock"
              aria-label="Search any item by name, other name, company, size or thickness"
            />
          </label>
        )}
        {actions}
      </div>

      {words.length > 0 && (
        matches.length === 0 ? (
          <p className="muted py-5">No items match “{query.trim()}”.</p>
        ) : (
          <>
            <p className="section-title mt-4 mb-2.5">
              {matches.length} {matches.length === 1 ? 'item' : 'items'}
              {matches.length > MAX_RESULTS && `, showing the first ${MAX_RESULTS}. Type more to narrow down.`}
            </p>
            <ul className="list-card">
              {shown.map(i => (
                <li key={i.key} className="flex items-center gap-2">
                  <Link
                    href={`/dashboard/inventory/${i.slug}?company=${i.companyId}`}
                    onClick={(e) => {
                      // A new tab or window leaves this one as it is
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                      setQuery('')
                      onOpen?.(i)
                    }}
                    className="row flex-1 min-w-0 -mx-1 px-1 rounded-lg hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
                  >
                    <span className="flex-1 min-w-0 flex flex-col gap-px">
                      <span className="row-title">{i.name}</span>
                      {/* Every other name, whichever name the search found it by */}
                      {i.aliases?.length > 0 && (
                        <span className="row-sub break-words">Also: {[...new Set(i.aliases)].join(', ')}</span>
                      )}
                      {multiWarehouse && i.byWarehouse.length > 0 && (
                        <span className="row-sub tabular-nums">
                          {i.byWarehouse.map(([w, q]) => `${w} ${formatQty(q)}`).join(', ')}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 flex flex-col items-end text-right">
                      <span className={`row-value ${i.total > 0 ? '' : 'status-bad'}`}>{formatQty(i.total)}</span>
                      <span className="row-sub font-semibold">in stock</span>
                    </span>
                    <ChevronRight size={20} className="shrink-0 muted" />
                  </Link>
                  {/* Computer only */}
                  <button type="button" onClick={() => openHistory(i, 'sold')} className="btn btn-secondary btn-sm hidden md:inline-flex shrink-0">
                    Last sold to
                  </button>
                  {showLastPurchased && (
                    <button type="button" onClick={() => openHistory(i, 'purchased')} className="btn btn-secondary btn-sm hidden md:inline-flex shrink-0">
                      Last purchased
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )
      )}

      {history && (
        <Modal
          onClose={() => setHistory(null)}
          panelClassName="bg-white dark:bg-neutral-900 rounded-2xl max-md:rounded-[16px] p-5 md:p-6 w-full max-w-2xl max-h-[90dvh] overflow-y-auto"
        >
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="min-w-0">
              <h2 className="text-xl max-md:text-[18px] max-md:leading-[1.35] font-semibold">{history.kind === 'purchased' ? 'Last purchased from' : 'Last sold to'}</h2>
              <p className="muted text-[15px] max-md:text-[13px] break-words">{history.name}</p>
            </div>
            <button type="button" onClick={() => setHistory(null)} aria-label="Close" className="btn-icon-plain -mr-2 -mt-1">
              <X size={22} />
            </button>
          </div>
          {history.rows === null ? (
            <p className="muted py-8 text-center">Loading…</p>
          ) : history.error ? (
            <p className="status-bad py-8 text-center">{history.error}</p>
          ) : history.rows.length === 0 ? (
            <p className="muted py-8 text-center">
              {history.kind === 'purchased'
                ? 'No purchase bill has this item yet.'
                : 'No challan has this item yet.'}
            </p>
          ) : (
            <div className="overflow-x-auto -mx-5 md:-mx-6">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>{history.kind === 'purchased' ? 'Supplier' : 'Customer'}</th>
                    <th>{history.kind === 'purchased' ? 'Bill' : 'Challan'}</th>
                    <th className="num">Qty</th>
                    <th className="num">Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {history.rows.map(r => (
                    <tr key={r.id}>
                      <td className="whitespace-nowrap">{formatDate(r.date)}</td>
                      <td className="font-semibold break-words">{history.kind === 'purchased' ? r.supplier : r.customer}</td>
                      <td className="whitespace-nowrap">
                        <Link
                          href={history.kind === 'purchased' ? `/dashboard/purchases/${r.purchaseId}` : `/dashboard/challans/${r.challanId}`}
                          className="link"
                        >
                          {history.kind === 'purchased' ? (r.purchaseNumber || 'View bill') : r.challanNumber}
                        </Link>
                      </td>
                      <td className="num">{formatQty(r.quantity)}</td>
                      <td className="num">{r.rate ? `₹${formatQty(r.rate)}` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
