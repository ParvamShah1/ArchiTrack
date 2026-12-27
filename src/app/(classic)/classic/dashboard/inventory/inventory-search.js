'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Search, ChevronRight, History, PackagePlus, X } from 'lucide-react'
import { formatQty } from '@/lib/stock-levels'
import { formatDate } from '@/lib/utils'
import Modal from '@/classic/components/modal'
import { getItemLastSales, getItemLastPurchases } from '@/app/actions/item-sales'

const MAX_RESULTS = 50

/**
 * Master search on the Inventory page: finds any stock item across all product
 * types and companies, by its real name or any of its other names (Item names).
 * `items`: [{ key, name, aliases: string[], slug, companyId, ids, total, byWarehouse: [[name, qty]] }]
 * (one per product, totals over all warehouses). A result opens its product
 * type with the company selected. On desktop each result also has "Last sold to":
 * the customers this item last went to, and (with `showLastPurchased`) "Last
 * purchased": the suppliers it last came from.
 */
export default function InventorySearch({ items, multiWarehouse = false, showLastPurchased = false }) {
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
    <div className="mb-6">
      <div className="relative">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={items.some(i => i.aliases?.length)
            ? 'Search any item — name, other name, company, grade, size…'
            : 'Search any item — company, type, grade, size, thickness…'}
          aria-label="Search inventory"
          className="w-full pl-10 pr-3 py-3 text-base border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-brand"
        />
      </div>

      {words.length > 0 && (
        <div className="mt-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
          {matches.length === 0 ? (
            <p className="px-4 py-6 text-center text-neutral-500 dark:text-neutral-400">No items match “{query.trim()}”</p>
          ) : (
            <>
              <p className="px-4 py-2 text-xs text-neutral-500 dark:text-neutral-400 border-b border-neutral-200 dark:border-neutral-800">
                {matches.length} {matches.length === 1 ? 'item' : 'items'}
                {matches.length > MAX_RESULTS && ` · showing the first ${MAX_RESULTS}, type more to narrow down`}
              </p>
              <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {shown.map(i => (
                  <li key={i.key} className="flex items-stretch">
                    <Link
                      href={`/dashboard/inventory/${i.slug}?company=${i.companyId}`}
                      className="flex flex-1 min-w-0 items-center gap-3 px-4 py-3 min-h-[56px] hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-neutral-900 dark:text-neutral-100 break-words">{i.name}</p>
                        {/* Every other name, whichever name the search found it by */}
                        {i.aliases?.length > 0 && (
                          <p className="text-xs text-brand mt-0.5 break-words">Also: {[...new Set(i.aliases)].join(', ')}</p>
                        )}
                        {multiWarehouse && i.byWarehouse.length > 0 && (
                          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                            {i.byWarehouse.map(([w, q]) => `${w}: ${formatQty(q)}`).join(' · ')}
                          </p>
                        )}
                      </div>
                      <span className={`shrink-0 text-lg font-bold tabular-nums ${i.total > 0 ? '' : 'text-neutral-400'}`}>
                        {formatQty(i.total)}
                      </span>
                      <ChevronRight size={18} className="shrink-0 text-neutral-400" />
                    </Link>
                    {/* Desktop only */}
                    <button
                      type="button"
                      onClick={() => openHistory(i, 'sold')}
                      className="hidden md:inline-flex shrink-0 items-center gap-2 px-4 text-sm font-medium text-brand border-l border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
                    >
                      <History size={16} /> Last sold to
                    </button>
                    {showLastPurchased && (
                      <button
                        type="button"
                        onClick={() => openHistory(i, 'purchased')}
                        className="hidden md:inline-flex shrink-0 items-center gap-2 px-4 text-sm font-medium text-brand border-l border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
                      >
                        <PackagePlus size={16} /> Last purchased
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {history && (
        <Modal
          onClose={() => setHistory(null)}
          panelClassName="bg-white dark:bg-neutral-900 rounded-2xl p-6 w-full max-w-2xl max-h-[90dvh] overflow-y-auto"
        >
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="text-lg font-bold">{history.kind === 'purchased' ? 'Last purchased from' : 'Last sold to'}</h2>
              <p className="text-sm text-neutral-500 dark:text-neutral-400 break-words">{history.name}</p>
            </div>
            <button
              type="button"
              onClick={() => setHistory(null)}
              aria-label="Close"
              className="inline-flex items-center justify-center w-11 h-11 shrink-0 rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10"
            >
              <X size={20} />
            </button>
          </div>
          {history.rows === null ? (
            <p className="py-8 text-center text-neutral-500 dark:text-neutral-400">Loading…</p>
          ) : history.error ? (
            <p className="py-8 text-center text-red-600 dark:text-red-400">{history.error}</p>
          ) : history.rows.length === 0 ? (
            <p className="py-8 text-center text-neutral-500 dark:text-neutral-400">
              {history.kind === 'purchased'
                ? 'No purchase bill has this item yet.'
                : 'This item hasn\u2019t been sold on any challan yet.'}
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-neutral-500 dark:text-neutral-400 border-b border-neutral-200 dark:border-neutral-800">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">{history.kind === 'purchased' ? 'Supplier' : 'Customer'}</th>
                  <th className="py-2 pr-3 font-medium">{history.kind === 'purchased' ? 'Bill' : 'Challan'}</th>
                  <th className="py-2 pr-3 font-medium text-right">Qty</th>
                  <th className="py-2 font-medium text-right">Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {history.rows.map(r => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatDate(r.date)}</td>
                    <td className="py-2.5 pr-3 font-medium break-words">{history.kind === 'purchased' ? r.supplier : r.customer}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <Link
                        href={history.kind === 'purchased' ? `/dashboard/purchases/${r.purchaseId}` : `/dashboard/challans/${r.challanId}`}
                        className="text-brand hover:underline"
                      >
                        {history.kind === 'purchased' ? (r.purchaseNumber || 'View bill') : r.challanNumber}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{formatQty(r.quantity)}</td>
                    <td className="py-2.5 text-right tabular-nums">{r.rate ? `₹${formatQty(r.rate)}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Modal>
      )}
    </div>
  )
}
