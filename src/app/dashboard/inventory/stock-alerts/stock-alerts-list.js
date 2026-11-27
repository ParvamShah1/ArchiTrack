'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Search, Plus } from 'lucide-react'
import { formatQty } from '@/lib/stock-levels'
import { poStatusText } from '@/lib/purchase-orders'
import { addPOItem } from '@/app/actions/purchase-orders'

const inputClass =
  'w-full px-3 py-2.5 text-base border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-brand'

export default function StockAlertsList({ out, low, initialTab = 'out', purchaseOrdersOn = false }) {
  const [tab, setTab] = useState(initialTab)
  const [search, setSearch] = useState('')
  const [companyId, setCompanyId] = useState('')

  const items = tab === 'out' ? out : low
  const companies = useMemo(() => {
    const m = new Map()
    for (const a of [...out, ...low]) {
      if (a.companyId && !m.has(a.companyId)) m.set(a.companyId, a.companyName || a.realName)
    }
    return [...m.entries()].sort((x, y) => x[1].localeCompare(y[1]))
  }, [out, low])

  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const shown = items.filter(a =>
    (!companyId || a.companyId === companyId) &&
    words.every(w => a.realName.toLowerCase().includes(w))
  )
  const qtyClass = tab === 'out' ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'

  return (
    <div className="space-y-4">
      {/* Tabs */}
      <div className="inline-flex p-1 rounded-xl bg-neutral-100 dark:bg-white/5">
        <TabButton active={tab === 'out'} onClick={() => setTab('out')} dot="bg-red-500" label="Out of stock" count={out.length} />
        <TabButton active={tab === 'low'} onClick={() => setTab('low')} dot="bg-amber-500" label="Low stock" count={low.length} />
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search item…" className={`${inputClass} pl-10`} />
        </div>
        {companies.length > 1 && (
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className={`${inputClass} sm:w-64`}>
            <option value="">All companies</option>
            {companies.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        )}
      </div>

      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
        {shown.length === 0 ? (
          <p className="px-5 py-12 text-center text-neutral-500">
            {items.length === 0
              ? (tab === 'out' ? 'Every tracked item has stock' : 'No tracked item is below its level')
              : 'No items match'}
          </p>
        ) : (
          <>
            {/* Mobile: cards */}
            <ul className="md:hidden divide-y divide-neutral-200 dark:divide-neutral-800">
              {shown.map(a => (
                <li key={a.key} className="px-4 py-3">
                  <p className="font-medium text-neutral-900 dark:text-neutral-100">{a.realName}</p>
                  <p className="mt-1 text-sm text-neutral-500 tabular-nums">
                    In stock <span className={`font-semibold ${qtyClass}`}>{formatQty(a.quantity)}</span>
                    {' · '}Level {formatQty(a.lowLevel)}
                    {' · '}Short by <span className="font-medium text-neutral-800 dark:text-neutral-200">{formatQty(shortBy(a))}</span>
                  </p>
                  {purchaseOrdersOn && <div className="mt-2"><POCell alert={a} /></div>}
                </li>
              ))}
            </ul>
            {/* Desktop: table */}
            <table className="hidden md:table w-full text-sm">
              <thead>
                <tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                  <th className="px-5 py-3 font-medium">Item</th>
                  <th className="px-5 py-3 font-medium text-right">In stock</th>
                  <th className="px-5 py-3 font-medium text-right">Level</th>
                  <th className="px-5 py-3 font-medium text-right">Short by</th>
                  {purchaseOrdersOn && <th className="px-5 py-3 font-medium">Purchase order</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {shown.map(a => (
                  <tr key={a.key}>
                    <td className="px-5 py-3 text-neutral-900 dark:text-neutral-100">{a.realName}</td>
                    <td className={`px-5 py-3 text-right font-semibold tabular-nums ${qtyClass}`}>{formatQty(a.quantity)}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-neutral-600 dark:text-neutral-400">{formatQty(a.lowLevel)}</td>
                    <td className="px-5 py-3 text-right tabular-nums font-medium">{formatQty(shortBy(a))}</td>
                    {purchaseOrdersOn && <td className="px-5 py-3"><POCell alert={a} /></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  )
}

// PO status of an alert item, or "Add to PO" (to its factory's draft, short-by quantity)
function POCell({ alert }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (alert.po) {
    return (
      <Link href={`/dashboard/inventory/purchase-orders/${alert.po.poId}`} className="text-sm text-brand hover:underline">
        {poStatusText(alert.po)}
      </Link>
    )
  }
  async function add() {
    setBusy(true)
    setError('')
    const r = await addPOItem(alert.inventoryId, String(Math.max(1, Math.ceil(shortBy(alert)))))
    setBusy(false)
    if (r.error) return setError(r.error)
    router.refresh()
  }
  return (
    <span className="inline-flex items-center gap-2 flex-wrap">
      <button
        type="button"
        onClick={add}
        disabled={busy}
        className="inline-flex items-center gap-1 px-3 min-h-[36px] rounded-lg border border-neutral-300 dark:border-neutral-700 text-sm font-medium hover:bg-neutral-100 dark:hover:bg-white/5 disabled:opacity-50"
      >
        <Plus size={15} /> {busy ? 'Adding…' : 'Add to PO'}
      </button>
      {error && <span className="text-xs text-red-600 dark:text-red-400">{error}</span>}
    </span>
  )
}

/** How many to get back up to the level. */
function shortBy(a) {
  return Math.max(0, Number(a.lowLevel) - Math.max(0, Number(a.quantity) || 0))
}

function TabButton({ active, onClick, dot, label, count }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 px-4 min-h-[40px] rounded-lg text-sm font-medium transition-colors ${
        active ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-sm' : 'text-neutral-600 dark:text-neutral-400'
      }`}
    >
      <span className={`w-2 h-2 rounded-full ${dot}`} />
      {label}
      <span className="text-neutral-500 font-normal">{count}</span>
    </button>
  )
}
