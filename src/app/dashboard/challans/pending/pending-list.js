'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, X } from 'lucide-react'
import Modal from '@/components/modal'
import ScreenHeader from '@/components/ui/screen-header'
import { SearchButton } from '@/components/ui/hub'
import SearchableSelect from '@/components/searchable-select'
import { useStockOptions } from '@/components/purchases/stock-picker'
import { formatQty } from '@/lib/stock-levels'
import { formatDate } from '@/lib/utils'
import { poStatusText } from '@/lib/purchase-orders'
import DeliverPending from '@/components/deliver-pending'
import { addPendingToPO, cancelPendingItem, createPendingItem } from '@/app/actions/pending-items'
import { btnGrid, fullPanel, gridBtn } from '../styles'
import { DialogHeader } from '../ui'

export default function PendingList({ header, items, canOrder, isViewer, customers, customerId }) {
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
      <ScreenHeader {...header}>
        <span className="contents md:hidden"><SearchButton /></span>
        {!isViewer && (
          <button type="button" onClick={() => setAddOpen(true)} className="btn btn-primary h-[46px] gap-1.5 pl-3 pr-4">
            <Plus size={20} /> Add
          </button>
        )}
      </ScreenHeader>

      <div className="flex flex-col gap-4">
        <p className="muted">What customers ordered that wasn&apos;t in stock. When the stock comes in, tap Deliver to send it on the same challan. If the customer cancels, edit the challan and lower the quantity.</p>

        {message && (
          <p role="status" className={message.error ? 'status-bad' : 'status-ok'}>
            {message.text}
            {message.challanId && (
              <> <Link href={`/dashboard/challans/${message.challanId}`} className="link">Print the updated challan</Link></>
            )}
          </p>
        )}

        {groups.length === 0 && <p className="muted py-8 text-center">Nothing pending.</p>}

        {groups.map(g => {
          // Goods billed on their challan are delivered from it; only the rest
          // needs a challan made
          const ready = !isViewer && g.lines.some(l => !l.billed && (l.stock || 0) > 0)
          const orderable = canOrder ? g.lines.filter(l => !l.po || l.po.status === 'draft') : []
          // One line to order: its button goes under the card. More: one on each line.
          const orderButton = (l, className) => (
            <button
              type="button"
              onClick={() => run(`po-${l.id}`, () => addPendingToPO(l.productKey))}
              disabled={!!busy}
              className={className}
            >
              {busy === `po-${l.id}` ? 'Adding…' : 'Add to order'}
            </button>
          )
          return (
            <section key={g.id} className="flex flex-col gap-2.5">
              <h2 className="section-title break-words">{g.name}</h2>
              <ul className="list-card">
                {g.lines.map(l => {
                  const inStock = (l.stock || 0) > 0
                  const poText = poStatusText(l.po)
                  return (
                    <li key={l.id} className="row">
                      <div className="flex-1 min-w-0 flex flex-col gap-px">
                        <p className="row-title">{l.description}</p>
                        <p className="row-sub">
                          {inStock ? `${formatQty(l.stock)} in stock` : 'Out of stock'}{poText && `, ${poText}`}
                        </p>
                        <p className="row-sub">
                          {formatDate(l.createdAt)}
                          {l.challanNumber && (
                            <>, {l.billed ? 'billed on' : 'from'} <Link href={`/dashboard/challans/${l.challanId}`} className="link">{l.challanNumber}</Link></>
                          )}
                          {!l.billed && ', not billed yet'}
                          {l.delivered > 0 && <>, {formatQty(l.delivered)} of {formatQty(l.quantity)} delivered</>}
                        </p>
                        <div className="flex flex-wrap gap-2 mt-1.5 empty:hidden">
                          {!isViewer && l.billed && (
                            <DeliverPending
                              line={l}
                              onDelivered={(line, qty) => setMessage({
                                text: `Delivered ${formatQty(qty)} of ${line.description} for ${line.customerName}.`,
                                challanId: line.challanId,
                              })}
                            />
                          )}
                          {orderable.length > 1 && orderable.includes(l) && orderButton(l, 'btn btn-secondary btn-sm min-h-[44px]')}
                        </div>
                      </div>
                      <p className="shrink-0 flex flex-col items-end tabular-nums">
                        <span className="row-value">{formatQty(l.remaining)}</span>
                        <span className={`text-[15px] ${inStock ? 'font-semibold muted' : 'status-bad'}`}>pending</span>
                      </p>
                      {!isViewer && !l.billed && (
                        <button
                          type="button"
                          onClick={() => run(`cancel-${l.id}`, () => cancelPendingItem(l.id), `Remove ${formatQty(l.remaining)} pending of ${l.description} for ${g.name}?`)}
                          disabled={!!busy}
                          aria-label="Remove pending item"
                          className="btn-icon-plain -mr-3"
                        >
                          <X size={20} />
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
              {(ready || orderable.length === 1) && (
                <div className="grid grid-cols-2 gap-2.5 mt-1.5">
                  {ready && <Link href={`/dashboard/challans/create?pending_customer=${g.id}`} className={gridBtn}>Make challan</Link>}
                  {orderable.length === 1 && orderButton(orderable[0], gridBtn)}
                </div>
              )}
            </section>
          )
        })}

        {canOrder && (
          <section className="flex flex-col gap-2.5">
            <h2 className="section-title">Ordering</h2>
            <div className={btnGrid}>
              {items.length > 0 && !customerId && (
                <button type="button" onClick={() => run('po-all', () => addPendingToPO())} disabled={!!busy} className={gridBtn}>
                  {busy === 'po-all' ? 'Adding…' : 'Add all to orders'}
                </button>
              )}
              <Link href="/dashboard/purchases/orders" className={gridBtn}>Purchase orders</Link>
            </div>
          </section>
        )}
      </div>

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
    <Modal onClose={onClose} panelClassName={fullPanel}>
      <DialogHeader title="Add pending item" onBack={onClose} />
      <p className="muted mt-3 mb-4">For an order you don&apos;t want to bill yet. It is billed when you make its challan.</p>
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
      <div className="action-bar">
        <button type="button" onClick={onClose} className="btn btn-secondary hidden md:inline-flex">Cancel</button>
        <button type="button" onClick={save} disabled={busy || !customerId || !inventoryId || !(Number(qty) > 0)} className="btn btn-primary btn-lg md:h-12 md:text-base">
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </Modal>
  )
}
