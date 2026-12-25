'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Search } from 'lucide-react'
import { formatQty } from '@/lib/stock-levels'
import { poStatusText } from '@/lib/purchase-orders'
import { addPOItem } from '@/app/actions/purchase-orders'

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
  const qtyClass = tab === 'out' ? 'status-bad' : 'status-warn'

  return (
    <div className="flex flex-col gap-4">
      {/* Tabs */}
      <div className="chips">
        <button type="button" onClick={() => setTab('out')} aria-pressed={tab === 'out'} className="chip">
          Out of stock <span className="tabular-nums font-normal">{out.length}</span>
        </button>
        <button type="button" onClick={() => setTab('low')} aria-pressed={tab === 'low'} className="chip">
          Running low <span className="tabular-nums font-normal">{low.length}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <label className="search flex-1">
          <Search size={20} />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search item" aria-label="Search item" />
        </label>
        {companies.length > 1 && (
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} aria-label="Company" className="field field-sm h-[52px] md:w-64">
            <option value="">All companies</option>
            {companies.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="muted py-6">
          {items.length === 0
            ? (tab === 'out' ? 'Nothing with a level is out of stock.' : 'Nothing is at or below its level.')
            : 'No items match.'}
        </p>
      ) : (
        <>
          {/* Phone: rows */}
          <ul className="list-card md:hidden">
            {shown.map(a => (
              <li key={a.key} className="py-3 flex flex-col gap-2">
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0 flex flex-col gap-px">
                    <span className="row-title">{a.realName}</span>
                    <span className="row-sub tabular-nums">
                      Keep at least {formatQty(a.lowLevel)}, short by {formatQty(shortBy(a))}
                    </span>
                  </div>
                  <span className={`shrink-0 text-[17px] tabular-nums ${qtyClass}`}>{formatQty(a.quantity)} left</span>
                </div>
                {purchaseOrdersOn && <POCell alert={a} />}
              </li>
            ))}
          </ul>
          {/* Computer: table */}
          <div className="hidden md:block card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="num">In stock</th>
                    <th className="num">Level</th>
                    <th className="num">Short by</th>
                    {purchaseOrdersOn && <th>Purchase order</th>}
                  </tr>
                </thead>
                <tbody>
                  {shown.map(a => (
                    <tr key={a.key}>
                      <td className="font-semibold">{a.realName}</td>
                      <td className={`num ${qtyClass}`}>{formatQty(a.quantity)}</td>
                      <td className="num muted">{formatQty(a.lowLevel)}</td>
                      <td className="num font-semibold">{formatQty(shortBy(a))}</td>
                      {purchaseOrdersOn && <td><POCell alert={a} /></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

// PO status of an alert item, or "Add to order" (to its factory's draft, short-by quantity)
function POCell({ alert }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (alert.po) {
    return (
      <Link href={`/dashboard/purchases/orders/${alert.po.poId}`} className="link text-[15px] inline-flex items-center min-h-[44px] md:min-h-0">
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
      <button type="button" onClick={add} disabled={busy} className="btn btn-secondary btn-sm h-11 md:h-10">
        {busy ? 'Adding…' : 'Add to order'}
      </button>
      {error && <span className="status-bad text-[15px]">{error}</span>}
    </span>
  )
}

/** How many to get back up to the level. */
function shortBy(a) {
  return Math.max(0, Number(a.lowLevel) - Math.max(0, Number(a.quantity) || 0))
}
