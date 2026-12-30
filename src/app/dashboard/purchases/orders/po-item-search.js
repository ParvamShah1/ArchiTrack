'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { Search, ChevronRight, X } from 'lucide-react'
import { PO_STATUS, poDate } from '@/lib/purchase-orders'
import { formatQty } from '@/lib/stock-levels'
import { getPOSearchItems } from '@/app/actions/purchase-orders'

const MAX_RESULTS = 50

/**
 * Item search on Purchase orders: which POs an item is on and whether it's in
 * draft, sent or received. Finds items by real name or any other name, the
 * same way as the Inventory search. `children` (the PO list) shows until
 * something is typed. The text is kept in the address (?item=) so coming back
 * from a PO shows the same results.
 */
export default function POItemSearch({ children }) {
  const pathname = usePathname()
  const params = useSearchParams()
  const [query, setQuery] = useState(params.get('item') || '')
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const loading = useRef(false)
  const searching = query.trim() !== ''

  // Loaded once, the first time something is typed (again on the next key after an error)
  useEffect(() => {
    if (!searching || items || error || loading.current) return
    loading.current = true
    getPOSearchItems()
      .then(r => { if (r.error) setError(r.error); else setItems(r.items) })
      .catch(() => setError('Could not load the items. Check your internet and try again.'))
      .finally(() => { loading.current = false })
  }, [searching, items, error])

  function change(text) {
    setQuery(text)
    setError('')
    const next = new URLSearchParams(window.location.search)
    if (text.trim()) next.set('item', text)
    else next.delete('item')
    const qs = next.toString()
    window.history.replaceState(null, '', qs ? `${pathname}?${qs}` : pathname)
  }

  const indexed = useMemo(
    () => (items || []).map(i => {
      const names = [i.name, ...i.aliases].map(n => {
        const lower = n.toLowerCase()
        return { lower, tight: lower.replace(/\s+/g, '') }
      })
      return { ...i, names, all: names.map(n => n.lower).join('\n') }
    }),
    [items]
  )

  const matches = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return []
    const tight = words.join('')
    return indexed
      .filter(i => words.every(w => i.all.includes(w)) || i.names.some(n => n.tight.includes(tight)))
      // Items on a PO first
      .sort((a, b) => (b.pos.length > 0) - (a.pos.length > 0) || a.name.localeCompare(b.name, undefined, { numeric: true }))
  }, [indexed, query])

  return (
    <>
      <div className="relative">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={e => change(e.target.value)}
          placeholder="Search an item to see its POs"
          aria-label="Search an item to see its POs"
          className="w-full pl-10 pr-12 min-h-[44px] text-base bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 border border-neutral-300 dark:border-neutral-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand placeholder-neutral-400 dark:placeholder-neutral-500"
        />
        {query && (
          <button
            type="button"
            onClick={() => change('')}
            aria-label="Clear search"
            className="absolute right-0 top-0 w-11 h-11 inline-flex items-center justify-center text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {!searching ? children : error ? (
        <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
      ) : (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
          {!items || matches.length === 0 ? (
            <p className="px-5 py-12 text-center text-neutral-500">{!items ? 'Loading…' : 'No item found with this name'}</p>
          ) : (
            <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {matches.slice(0, MAX_RESULTS).map(i => <ItemResult key={i.key} item={i} />)}
            </ul>
          )}
          {matches.length > MAX_RESULTS && (
            <p className="px-4 sm:px-5 py-3 text-sm text-neutral-500 border-t border-neutral-200 dark:border-neutral-800">
              Showing {MAX_RESULTS} of {matches.length} items. Type more of the name to narrow it down.
            </p>
          )}
        </div>
      )}
    </>
  )
}

function ItemResult({ item }) {
  const aliases = [...new Set(item.aliases)]
  return (
    <li className="py-3">
      <div className="px-4 sm:px-5">
        <p className="font-medium text-neutral-900 dark:text-neutral-100 break-words">{item.name}</p>
        {aliases.length > 0 && <p className="text-xs text-brand mt-0.5 break-words">Also: {aliases.join(', ')}</p>}
        {item.pos.length === 0 && <p className="text-sm text-neutral-500 mt-1">Not on any PO</p>}
      </div>
      {item.pos.length > 0 && (
        <ul className="mt-1">
          {item.pos.map(p => (
            <li key={p.id}>
              <Link
                href={`/dashboard/purchases/orders/${p.id}`}
                className="flex items-center gap-3 px-4 sm:px-5 py-2 min-h-[44px] hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-neutral-900 dark:text-neutral-100 flex items-center gap-2 flex-wrap">
                    <span>{p.poNumber} · {p.supplierName}</span>
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${PO_STATUS[p.status]?.className}`}>
                      {PO_STATUS[p.status]?.label}
                    </span>
                  </p>
                  <p className="text-sm text-neutral-500 mt-0.5">
                    {p.status === 'draft'
                      ? `${formatQty(p.quantity)} qty${p.ticked ? '' : ', not ticked'}`
                      : `${formatQty(p.received)} of ${formatQty(p.quantity)} received`}
                    {` · ${p.sent ? 'sent ' : ''}${poDate(p.date)}`}
                  </p>
                </div>
                <ChevronRight size={18} className="shrink-0 text-neutral-400" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}
