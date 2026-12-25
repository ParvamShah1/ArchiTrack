'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, X } from 'lucide-react'
import Modal from '@/components/modal'
import SearchableSelect from '@/components/searchable-select'
import { useStockOptions } from '@/components/purchases/stock-picker'
import { formatQty } from '@/lib/stock-levels'
import { formatDate } from '@/lib/utils'
import { poStatusText } from '@/lib/purchase-orders'
import { addPendingToPO, cancelPendingItem, createPendingItem } from '@/app/actions/pending-items'

export default function PendingList({ items, canOrder, isViewer, customers, customerId }) {
  const router = useRouter()
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState(null) // { error?, text }
  const [addOpen, setAddOpen] = useState(false)

  // customer → lines, customers by name
  const groups = useMemo(() => {
    const m = new Map()
    for (const i of items) {
      if (!m.has(i.customerId)) m.set(i.customerId, { id: i.customerId, name: i.customerName, lines: [] })
      m.get(i.customerId).lines.push(i)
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
    <div className="flex flex-col gap-4">
      <p className="muted">
        Goods customers ordered that you still have to deliver. Make the challan when the stock comes in; whatever isn&apos;t delivered stays pending.
      </p>

      <div className="flex flex-wrap gap-2.5">
        {!isViewer && (
          <button type="button" onClick={() => setAddOpen(true)} className="btn btn-primary">
            <Plus size={20} /> Add
          </button>
        )}
        {canOrder && items.length > 0 && !customerId && (
          <button type="button" onClick={() => run('po-all', () => addPendingToPO())} disabled={!!busy} className="btn btn-secondary">
            {busy === 'po-all' ? 'Adding…' : 'Add all to purchase orders'}
          </button>
        )}
        {canOrder && (
          <Link href="/dashboard/purchases/orders" className="btn btn-secondary">Purchase orders</Link>
        )}
      </div>

      {message && (
        <p role="status" className={message.error ? 'status-bad' : 'status-ok'}>{message.text}</p>
      )}

      {groups.length === 0 ? (
        <p className="muted py-8 text-center">Nothing pending.</p>
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map(g => {
            const ready = g.lines.some(l => (l.stock || 0) > 0)
            return (
              <section key={g.id} className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <h2 className="text-[17px] font-semibold break-words">{g.name}</h2>
                  <p className="row-sub tabular-nums">
                    {g.lines.length} {g.lines.length === 1 ? 'item' : 'items'}, {formatQty(g.lines.reduce((s, l) => s + l.remaining, 0))} pending
                  </p>
                </div>
                <div className="card px-4">
                  <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {g.lines.map(l => {
                      const inStock = (l.stock || 0) > 0
                      const poText = poStatusText(l.po)
                      return (
                        <li key={l.id} className="py-3 flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
                          <div className="flex items-start gap-3 flex-1 min-w-0">
                            <div className="flex-1 min-w-0 flex flex-col gap-px">
                              <p className="row-title">{l.description}</p>
                              <p className="text-[15px]">
                                <span className={inStock ? 'status-ok' : 'status-bad'}>
                                  {inStock ? `${formatQty(l.stock)} in stock` : 'Out of stock'}
                                </span>
                                {poText && <span className="muted">, {poText}</span>}
                              </p>
                              <p className="row-sub">
                                {formatDate(l.createdAt)}
                                {l.challanNumber && (
                                  <>, from <Link href={`/dashboard/challans/${l.challanId}`} className="link">{l.challanNumber}</Link></>
                                )}
                                {l.delivered > 0 && <>, {formatQty(l.delivered)} of {formatQty(l.quantity)} delivered</>}
                              </p>
                            </div>
                            <p className="shrink-0 text-right status-warn tabular-nums">{formatQty(l.remaining)} pending</p>
                          </div>
                          {(canOrder && (!l.po || l.po.status === 'draft') || !isViewer) && (
                            <div className="flex items-center gap-2 shrink-0">
                              {canOrder && (!l.po || l.po.status === 'draft') && (
                                <button
                                  type="button"
                                  onClick={() => run(`po-${l.id}`, () => addPendingToPO(l.productKey))}
                                  disabled={!!busy}
                                  className="btn btn-secondary btn-sm min-h-[44px]"
                                >
                                  {busy === `po-${l.id}` ? 'Adding…' : 'Add to order'}
                                </button>
                              )}
                              {!isViewer && (
                                <button
                                  type="button"
                                  onClick={() => run(`cancel-${l.id}`, () => cancelPendingItem(l.id), `Remove ${formatQty(l.remaining)} pending of ${l.description} for ${g.name}?`)}
                                  disabled={!!busy}
                                  aria-label="Remove pending item"
                                  className="btn-icon-plain ml-auto md:ml-0"
                                >
                                  <X size={20} />
                                </button>
                              )}
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                  {!isViewer && ready && (
                    <div className="py-3 border-t border-neutral-100 dark:border-neutral-800">
                      <Link href={`/dashboard/challans/create?pending_customer=${g.id}`} className="btn btn-primary w-full md:w-auto">
                        Make challan
                      </Link>
                    </div>
                  )}
                </div>
              </section>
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
      <h2 className="text-[22px] font-semibold leading-tight tracking-tight">Add pending item</h2>
      <p className="muted mt-1 mb-5">For an order you couldn&apos;t bill at all because the item is out of stock.</p>
      <div className="flex flex-col gap-4">
        <div>
          <label className="field-label">Customer</label>
          <SearchableSelect
            options={customers.map(c => ({ value: c.id, label: c.name }))}
            value={customerId}
            onChange={setCustomerId}
            placeholder="Search customer…"
            disabled={!!fixedCustomerId}
          />
        </div>
        <div>
          <label className="field-label">Stock item</label>
          <SearchableSelect
            options={(options || []).map(o => ({ value: o.inventoryId, label: `${o.name}  (stock ${formatQty(o.stock)})` }))}
            value={inventoryId}
            onChange={setInventoryId}
            placeholder={options ? 'Search stock item…' : 'Loading items…'}
            disabled={!options}
          />
        </div>
        <div>
          <label htmlFor="pending_qty" className="field-label">Quantity pending</label>
          <input
            id="pending_qty"
            inputMode="decimal"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="field tabular-nums"
          />
        </div>
      </div>
      {error && <p role="alert" className="mt-3 status-bad">{error}</p>}
      <div className="flex flex-col-reverse gap-2.5 mt-6 md:flex-row md:justify-end">
        <button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button>
        <button type="button" onClick={save} disabled={busy || !customerId || !inventoryId || !(Number(qty) > 0)} className="btn btn-primary">
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </Modal>
  )
}
