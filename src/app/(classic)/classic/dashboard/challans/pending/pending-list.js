'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, FileText, ClipboardList, X } from 'lucide-react'
import Modal from '@/classic/components/modal'
import SearchableSelect from '@/classic/components/searchable-select'
import { useStockOptions } from '@/classic/components/purchases/stock-picker'
import { formatQty } from '@/lib/stock-levels'
import { formatDate } from '@/lib/utils'
import { poStatusText } from '@/lib/purchase-orders'
import DeliverPending from '@/classic/components/deliver-pending'
import { addPendingToPO, cancelPendingItem, createPendingItem } from '@/app/actions/pending-items'

const btn = 'inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl font-medium transition-colors disabled:opacity-50'
const btnPlain = `${btn} border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-white/5`
const btnBrand = `${btn} bg-brand text-brand-contrast hover:bg-brand-dark`

export default function PendingList({ items, canOrder, isViewer, customers, customerId }) {
  const router = useRouter()
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState(null) // { error?, text }
  const [addOpen, setAddOpen] = useState(false)

  // customer → lines, customers by name
  const groups = useMemo(() => {
    const m = new Map()
    for (const i of items) {
      const key = i.customerId || `name:${i.customerName}`
      if (!m.has(key)) m.set(key, { id: key, name: i.customerName, lines: [] })
      m.get(key).lines.push(i)
    }
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name))
  }, [items])

  async function run(key, fn, confirmText) {
    if (confirmText && !confirm(confirmText)) return
    setBusy(key)
    setMessage(null)
    const r = await fn()
    setBusy('')
    if (r?.error) return setMessage({ error: true, text: r.error })
    if (r?.added !== undefined) {
      setMessage({
        text: r.added
          ? `${r.added} ${r.added === 1 ? 'item' : 'items'} put on the purchase order drafts.`
          : 'Nothing new to order — these items are already on a purchase order.',
      })
    }
    router.refresh()
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-4">
        {!isViewer && (
          <button type="button" onClick={() => setAddOpen(true)} className={btnPlain}>
            <Plus size={18} /> Add pending item
          </button>
        )}
        {canOrder && items.length > 0 && !customerId && (
          <button type="button" onClick={() => run('po-all', () => addPendingToPO())} disabled={!!busy} className={btnPlain}>
            <ClipboardList size={18} /> {busy === 'po-all' ? 'Adding…' : 'Add all to purchase orders'}
          </button>
        )}
        {canOrder && (
          <Link href="/dashboard/purchases/orders" className={btnPlain}>Purchase orders</Link>
        )}
      </div>

      {message && (
        <p className={`mb-4 text-sm ${message.error ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400'}`}>
          {message.text}
          {message.challanId && (
            <> <Link href={`/dashboard/challans/${message.challanId}`} className="font-medium underline">Print the updated challan</Link></>
          )}
        </p>
      )}

      {groups.length === 0 ? (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-10 text-center text-neutral-600 dark:text-neutral-400">
          Nothing pending.
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map(g => {
            // Goods billed on their challan are delivered from it; only the
            // rest needs a challan made
            const ready = g.lines.some(l => !l.billed && (l.stock || 0) > 0)
            return (
              <div key={g.id} className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-neutral-200 dark:border-neutral-800">
                  <div className="min-w-0">
                    <p className="font-semibold break-words">{g.name}</p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {g.lines.length} {g.lines.length === 1 ? 'item' : 'items'} · {formatQty(g.lines.reduce((s, l) => s + l.remaining, 0))} pending
                    </p>
                  </div>
                  {!isViewer && ready && (
                    <Link href={`/dashboard/challans/create?pending_customer=${g.id}`} className={btnBrand}>
                      <FileText size={18} /> Make challan
                    </Link>
                  )}
                </div>
                <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {g.lines.map(l => {
                    const inStock = (l.stock || 0) > 0
                    const poText = poStatusText(l.po)
                    return (
                      <li key={l.id} className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 sm:px-5 py-3">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium break-words">{l.description}</p>
                          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                            {formatDate(l.createdAt)}
                            {l.challanNumber && (
                              <> · {l.billed ? 'billed on' : 'from'} <Link href={`/dashboard/challans/${l.challanId}`} className="text-brand hover:underline">{l.challanNumber}</Link></>
                            )}
                            {!l.billed && <> · not billed yet</>}
                            {l.delivered > 0 && <> · {formatQty(l.delivered)} of {formatQty(l.quantity)} delivered</>}
                          </p>
                          <p className="text-xs mt-0.5">
                            <span className={inStock ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'}>
                              {inStock ? `${formatQty(l.stock)} in stock, ready to deliver` : 'Out of stock'}
                            </span>
                            {poText && <span className="text-neutral-500 dark:text-neutral-400"> · {poText}</span>}
                          </p>
                        </div>
                        <div className="shrink-0 sm:text-right">
                          <span className="text-lg font-bold tabular-nums text-amber-700 dark:text-amber-400">{formatQty(l.remaining)}</span>
                          <span className="text-xs text-neutral-500 dark:text-neutral-400"> pending</span>
                        </div>
                        <div className="flex flex-wrap gap-2 shrink-0">
                          {canOrder && (!l.po || l.po.status === 'draft') && (
                            <button
                              type="button"
                              onClick={() => run(`po-${l.id}`, () => addPendingToPO(l.productKey))}
                              disabled={!!busy}
                              className={btnPlain}
                            >
                              <ClipboardList size={18} /> {busy === `po-${l.id}` ? 'Adding…' : 'Add to PO'}
                            </button>
                          )}
                          {!isViewer && l.billed && (
                            <DeliverPending
                              line={l}
                              onDelivered={(line, qty) => setMessage({
                                text: `Delivered ${formatQty(qty)} of ${line.description} for ${line.customerName}.`,
                                challanId: line.challanId,
                              })}
                            />
                          )}
                          {!isViewer && !l.billed && (
                            <button
                              type="button"
                              onClick={() => run(`cancel-${l.id}`, () => cancelPendingItem(l.id), `Remove ${formatQty(l.remaining)} pending of ${l.description} for ${g.name}?`)}
                              disabled={!!busy}
                              aria-label="Remove pending item"
                              className="inline-flex items-center justify-center w-11 h-11 rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10 disabled:opacity-50"
                            >
                              <X size={18} />
                            </button>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </div>
      )}

      {addOpen && (
        <AddPendingModal
          customers={customers}
          customerId={customerId}
          onClose={() => setAddOpen(false)}
          onAdded={() => { setAddOpen(false); router.refresh() }}
        />
      )}
    </div>
  )
}

function AddPendingModal({ customers, customerId: fixedCustomerId, onClose, onAdded }) {
  const options = useStockOptions(true)
  const [customerId, setCustomerId] = useState(fixedCustomerId || '')
  const [inventoryId, setInventoryId] = useState('')
  const [qty, setQty] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    setBusy(true)
    setError('')
    const r = await createPendingItem({ customerId, inventoryId, quantity: qty })
    setBusy(false)
    if (r.error) return setError(r.error)
    onAdded()
  }

  return (
    <Modal onClose={onClose} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl p-6 w-full max-w-md max-h-[90dvh] overflow-y-auto">
      <h2 className="text-lg font-bold">Add pending item</h2>
      <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5 mb-4">For an order you don&apos;t want to bill yet. It is billed when you make its challan.</p>
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Customer</label>
          <SearchableSelect
            options={customers.map(c => ({ value: c.id, label: c.name }))}
            value={customerId}
            onChange={setCustomerId}
            placeholder="Search customer…"
            disabled={!!fixedCustomerId}
          />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Item</label>
          <SearchableSelect
            options={(options || []).map(o => ({ value: o.inventoryId, label: `${o.name}  (stock ${formatQty(o.stock)})` }))}
            value={inventoryId}
            onChange={setInventoryId}
            placeholder={options ? 'Search stock item…' : 'Loading items…'}
            disabled={!options}
          />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Quantity pending</label>
          <input
            inputMode="decimal"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="w-full px-3 py-2.5 text-base border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-brand"
          />
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex justify-end gap-2 mt-6">
        <button type="button" onClick={onClose} className={btnPlain}>Cancel</button>
        <button type="button" onClick={save} disabled={busy || !customerId || !inventoryId || !(Number(qty) > 0)} className={btnBrand}>
          {busy ? 'Saving…' : 'Add'}
        </button>
      </div>
    </Modal>
  )
}
