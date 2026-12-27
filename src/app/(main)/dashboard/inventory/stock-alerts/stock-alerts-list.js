'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Search } from 'lucide-react'
import { formatQty } from '@/lib/stock-levels'
import { poStatusText, poDate } from '@/lib/purchase-orders'
import { addPOItem } from '@/app/actions/purchase-orders'

/**
 * Need ordering: items out of stock, then running low (`lowFirst` turns that
 * round, for the "Low stock" link on the overview). Coming from suppliers: sent
 * orders still waiting for goods (`coming`, null without purchase orders).
 */
export default function StockAlertsList({ out, low, coming = null, lowFirst = false, purchaseOrdersOn = false, showPurchaseOrders = false }) {
  const [view, setView] = useState('need') // need | coming
  const [search, setSearch] = useState('')
  const [companyId, setCompanyId] = useState('')

  const companies = useMemo(() => {
    const m = new Map()
    for (const a of [...out, ...low]) {
      if (a.companyId && !m.has(a.companyId)) m.set(a.companyId, a.companyName || a.realName)
    }
    return [...m.entries()].sort((x, y) => x[1].localeCompare(y[1]))
  }, [out, low])

  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const matching = items => items.filter(a =>
    (!companyId || a.companyId === companyId) &&
    words.every(w => a.realName.toLowerCase().includes(w))
  )
  const groups = [
    { key: 'out', title: 'Out of stock', tone: 'status-bad', items: matching(out) },
    { key: 'low', title: 'Running low', tone: 'status-warn', items: matching(low) },
  ].filter(g => g.items.length)
  if (lowFirst) groups.reverse()
  const waiting = (coming || []).filter(o => o.pending > 0)

  return (
    <div className="flex flex-col gap-4">
      {coming && (
        <div className="tabs">
          <button type="button" onClick={() => setView('need')} aria-pressed={view === 'need'} className="tab">Need ordering</button>
          <button type="button" onClick={() => setView('coming')} aria-pressed={view === 'coming'} className="tab">Coming from suppliers</button>
        </div>
      )}

      {view === 'coming' ? (
        waiting.length === 0 ? (
          <p className="muted py-6">No goods coming. Every sent order is received.</p>
        ) : (
          <section className="flex flex-col gap-2.5">
            <h2 className="section-title">Waiting for goods</h2>
            <ul className="list-card">
              {waiting.map(o => (
                <li key={o.id}>
                  <Link href={`/dashboard/purchases/orders/${o.id}`} prefetch={false} className="row">
                    <span className="flex-1 min-w-0 flex flex-col gap-px">
                      <span className="row-title">{o.supplierName}</span>
                      <span className="row-sub">{o.poNumber}, sent {poDate(o.sentAt)}</span>
                    </span>
                    <span className="shrink-0 flex flex-col items-end">
                      <span className="row-value">{formatQty(o.pending)}</span>
                      <span className="status-warn text-[15px] max-md:text-[13px]">coming</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )
      ) : (
        <>
          {out.length + low.length > 0 && (
            <div className="flex flex-col md:flex-row gap-3">
              <label className="search md:flex-1">
                <Search size={21} strokeWidth={1.8} />
                <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search item" aria-label="Search item" />
              </label>
              {companies.length > 1 && (
                <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} aria-label="Company" className="field field-sm h-[52px] max-md:h-[44px] md:w-64">
                  <option value="">All companies</option>
                  {companies.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              )}
            </div>
          )}

          {groups.length === 0 && (
            <p className="muted py-6">
              {out.length + low.length === 0 ? 'Nothing is at or below its level.' : 'No items match.'}
            </p>
          )}

          {groups.map(g => (
            <section key={g.key} className="flex flex-col gap-2.5">
              <h2 className="section-title">{g.title} <span className="hidden md:inline tabular-nums">({g.items.length})</span></h2>
              {/* Phone: rows */}
              <ul className="list-card md:hidden">
                {g.items.map(a => (
                  <li key={a.key} className="row">
                    <div className="flex-1 min-w-0 flex flex-col gap-px">
                      <span className="row-title">{a.realName}</span>
                      <span className="row-sub tabular-nums">
                        Keep at least {formatQty(a.lowLevel)}, short by {formatQty(shortBy(a))}
                      </span>
                      {purchaseOrdersOn && <POCell alert={a} />}
                    </div>
                    <span className="shrink-0 self-start flex flex-col items-end">
                      <span className="row-value">{formatQty(a.quantity)}</span>
                      <span className={`text-[15px] max-md:text-[13px] ${g.tone}`}>left</span>
                    </span>
                  </li>
                ))}
              </ul>
              {/* Computer: table */}
              <div className="hidden md:block card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="tbl table-fixed min-w-[640px]">
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th className="num w-28">In stock</th>
                        <th className="num w-28">Level</th>
                        <th className="num w-28">Short by</th>
                        {purchaseOrdersOn && <th className="w-64">Purchase order</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {g.items.map(a => (
                        <tr key={a.key}>
                          <td className="font-semibold break-words">{a.realName}</td>
                          <td className={`num ${g.tone}`}>{formatQty(a.quantity)}</td>
                          <td className="num muted">{formatQty(a.lowLevel)}</td>
                          <td className="num font-semibold">{formatQty(shortBy(a))}</td>
                          {purchaseOrdersOn && <td><POCell alert={a} /></td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          ))}
        </>
      )}

      <div className="grid grid-cols-2 gap-2.5 md:flex">
        <Link href="/dashboard/inventory/stock-levels" className="btn btn-secondary h-[50px] max-md:h-[44px] px-2.5 md:h-12 md:px-[22px]">Stock levels</Link>
        {showPurchaseOrders && (
          <Link href="/dashboard/purchases/orders" className="btn btn-secondary h-[50px] max-md:h-[44px] px-2.5 md:h-12 md:px-[22px]">Purchase orders</Link>
        )}
      </div>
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
      <Link href={`/dashboard/purchases/orders/${alert.po.poId}`} className="link text-[15px] max-md:text-[13px] inline-flex items-center min-h-[44px] md:min-h-0">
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
      <button type="button" onClick={add} disabled={busy} className="link text-[15px] max-md:text-[13px] inline-flex items-center min-h-[44px] md:btn md:btn-secondary md:btn-sm md:min-h-0 md:no-underline disabled:opacity-50">
        {busy ? 'Adding…' : 'Add to order'}
      </button>
      {error && <span className="status-bad text-[15px] max-md:text-[13px]">{error}</span>}
    </span>
  )
}

/** How many to get back up to the level. */
function shortBy(a) {
  return Math.max(0, Number(a.lowLevel) - Math.max(0, Number(a.quantity) || 0))
}
