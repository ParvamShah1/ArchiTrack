'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { X, Send, PackageCheck, Ban, Lock, Plus } from 'lucide-react'
import Modal from '@/components/modal'
import SearchableSelect from '@/components/searchable-select'
import { PO_STATUS, PO_NOTES_MAX, poDate, poMessage, parsePOQuantity } from '@/lib/purchase-orders'
import { formatQty } from '@/lib/stock-levels'
import {
  updatePOItem,
  removePOItem,
  updatePONotes,
  sendPurchaseOrder,
  receiveGoods,
  closePurchaseOrder,
  cancelPurchaseOrder,
  addPOItem,
  getPOCompanyItems,
} from '@/app/actions/purchase-orders'

const inputClass =
  'w-full px-3 py-2.5 text-base border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-brand'
const btnOutline =
  'inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 font-medium hover:bg-neutral-100 dark:hover:bg-white/5 disabled:opacity-50'
const btnBrand =
  'inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-xl bg-brand text-brand-contrast font-medium hover:bg-brand-dark disabled:opacity-50'

function openWhatsApp(text) {
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank')
}

export default function PODetail({ po, items: initialItems, receipts, warehouses, businessName }) {
  const router = useRouter()
  const [items, setItems] = useState(initialItems)
  const [notes, setNotes] = useState(po.notes || '')
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const [receiveOpen, setReceiveOpen] = useState(false)

  const isDraft = po.status === 'draft'
  const isOpenSent = po.status === 'sent' || po.status === 'partly_received'
  const ticked = items.filter(i => i.selected)
  const pendingTotal = ticked.reduce((s, i) => s + Math.max(0, i.quantity - i.received), 0)
  const anyReceived = items.some(i => i.received > 0)

  function patchItem(id, patch) {
    setItems(prev => prev.map(i => (i.id === id ? { ...i, ...patch } : i)))
  }

  async function saveNotes() {
    if ((po.notes || '') === notes.trim()) return
    const r = await updatePONotes(po.id, notes)
    if (r.error) setError(r.error)
  }

  async function send() {
    if (ticked.length === 0) return setError('Tick at least one item to order')
    if (ticked.some(i => !(i.quantity > 0))) return setError('Every ticked item needs a quantity')
    setError('')
    // Open WhatsApp first (in the tap) so the browser doesn't block it
    openWhatsApp(poMessage({ businessName, po, lines: ticked, notes }))
    setBusy('send')
    await updatePONotes(po.id, notes)
    const r = await sendPurchaseOrder(po.id)
    setBusy(null)
    if (r.error) return setError(`WhatsApp opened, but the PO wasn't marked sent: ${r.error}`)
    router.refresh()
  }

  function resend() {
    openWhatsApp(poMessage({ businessName, po, lines: ticked, notes }))
  }

  async function run(name, fn, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return
    setBusy(name)
    setError('')
    const r = await fn()
    setBusy(null)
    if (r.error) return setError(r.error)
    router.refresh()
  }

  const status = PO_STATUS[po.status]

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand flex items-center gap-3 flex-wrap">
            {po.po_number}
            <span className={`inline-flex px-2.5 py-1 rounded-full text-sm font-medium ${status?.className}`}>{status?.label}</span>
          </h1>
          <p className="text-neutral-600 dark:text-neutral-400 mt-1">
            To <b className="text-neutral-900 dark:text-neutral-100">{po.company_name || 'No company'}</b>
            {po.sent_at ? ` · sent ${poDate(po.sent_at)}` : ` · started ${poDate(po.created_at)}`}
            {po.auto_created && isDraft && ' · made automatically'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isDraft && (
            <>
              <button type="button" onClick={send} disabled={!!busy || ticked.length === 0} className={btnBrand}>
                <Send size={18} /> {busy === 'send' ? 'Sending…' : 'Send on WhatsApp'}
              </button>
              <button
                type="button"
                onClick={() => run('cancel', () => cancelPurchaseOrder(po.id), 'Discard this draft? Its items won\'t be added to a PO automatically until they are restocked.')}
                disabled={!!busy}
                className={btnOutline}
              >
                <Ban size={18} /> Discard
              </button>
            </>
          )}
          {isOpenSent && (
            <>
              <button type="button" onClick={() => setReceiveOpen(true)} disabled={!!busy} className={btnBrand}>
                <PackageCheck size={18} /> Receive goods
              </button>
              <button type="button" onClick={resend} className={btnOutline}>
                <Send size={18} /> Send again
              </button>
              {anyReceived ? (
                <button
                  type="button"
                  onClick={() => run('close', () => closePurchaseOrder(po.id), `Close ${po.po_number}? The ${formatQty(pendingTotal)} still pending won't be expected any more, and those items can be ordered again.`)}
                  disabled={!!busy}
                  className={btnOutline}
                >
                  <Lock size={18} /> Close PO
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => run('cancel', () => cancelPurchaseOrder(po.id), `Cancel ${po.po_number}? Tell the factory too.`)}
                  disabled={!!busy}
                  className={btnOutline}
                >
                  <Ban size={18} /> Cancel PO
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {/* Lines */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-neutral-200 dark:border-neutral-800 text-sm text-neutral-500 flex justify-between gap-3">
          <span>
            {isDraft
              ? `${ticked.length} of ${items.length} ticked · ${formatQty(ticked.reduce((s, i) => s + (i.quantity || 0), 0))} qty`
              : `${ticked.length} item${ticked.length === 1 ? '' : 's'}${isOpenSent ? ` · ${formatQty(pendingTotal)} pending` : ''}`}
          </span>
          <span className="hidden sm:inline">{isDraft ? 'Order qty' : 'Received / ordered'}</span>
        </div>
        {items.length === 0 ? (
          <p className="px-5 py-10 text-center text-neutral-500">No items yet — add some below.</p>
        ) : (
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {items.map(i => (
              isDraft
                ? <DraftLine key={i.id} item={i} onPatch={(p) => patchItem(i.id, p)} onRemoved={() => setItems(prev => prev.filter(x => x.id !== i.id))} onError={setError} />
                : <SentLine key={i.id} item={i} />
            ))}
          </ul>
        )}
        {isDraft && <AddLine companyId={po.company_id} onAdded={() => router.refresh()} />}
      </div>

      {/* Notes */}
      {(isDraft || isOpenSent || po.notes) && (
        <div>
          <label className="block text-sm font-medium mb-1">Note for the factory</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={saveNotes}
            disabled={!(isDraft || isOpenSent)}
            maxLength={PO_NOTES_MAX}
            rows={2}
            placeholder="e.g. Deliver to the back godown"
            className={inputClass}
          />
        </div>
      )}

      {/* Delivery history */}
      {receipts.length > 0 && (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
          <p className="px-4 sm:px-5 py-3 border-b border-neutral-200 dark:border-neutral-800 text-sm font-medium">Goods received</p>
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800 text-sm">
            {receipts.map(r => (
              <li key={r.id} className="px-4 sm:px-5 py-2.5 flex justify-between gap-3">
                <span className="truncate">{items.find(i => i.id === r.itemId)?.description || 'Item'}</span>
                <span className="shrink-0 text-neutral-500">
                  <b className="text-neutral-900 dark:text-neutral-100">+{formatQty(r.quantity)}</b>
                  {warehouses.length > 1 && r.warehouseName && ` · ${r.warehouseName}`}
                  {` · ${poDate(r.receivedAt)}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {receiveOpen && (
        <ReceiveModal
          po={po}
          items={ticked.filter(i => i.received < i.quantity).concat(ticked.filter(i => i.received >= i.quantity))}
          warehouses={warehouses}
          onClose={() => setReceiveOpen(false)}
          onDone={() => { setReceiveOpen(false); router.refresh() }}
        />
      )}
    </div>
  )
}

function StockCaption({ item }) {
  if (item.stock == null) return null
  return (
    <span>
      Stock {formatQty(item.stock)}
      {item.lowLevel != null && ` · level ${formatQty(item.lowLevel)}`}
    </span>
  )
}

function DraftLine({ item, onPatch, onRemoved, onError }) {
  const [text, setText] = useState(String(item.quantity))
  const [busy, setBusy] = useState(false)

  async function toggle() {
    const next = !item.selected
    onPatch({ selected: next })
    const r = await updatePOItem(item.id, { selected: next })
    if (r.error) { onPatch({ selected: !next }); onError(r.error) }
  }

  async function saveQty() {
    if (text.trim() === String(item.quantity)) return
    const q = parsePOQuantity(text)
    if (q === undefined) { setText(String(item.quantity)); return onError('Enter a quantity above 0') }
    const r = await updatePOItem(item.id, { quantity: text })
    if (r.error) { setText(String(item.quantity)); return onError(r.error) }
    onPatch({ quantity: q })
    onError('')
  }

  async function remove() {
    setBusy(true)
    const r = await removePOItem(item.id)
    setBusy(false)
    if (r.error) return onError(r.error)
    onRemoved()
  }

  return (
    <li className={`px-4 sm:px-5 py-3 flex items-center gap-3 ${item.selected ? '' : 'opacity-60'}`}>
      <input
        type="checkbox"
        checked={item.selected}
        onChange={toggle}
        aria-label={`Order ${item.description}`}
        className="w-5 h-5 shrink-0 accent-[var(--color-brand)]"
      />
      <div className="min-w-0 flex-1">
        <p className={`font-medium text-neutral-900 dark:text-neutral-100 ${item.selected ? '' : 'line-through'}`}>{item.description}</p>
        <p className="text-xs text-neutral-500 mt-0.5"><StockCaption item={item} /></p>
      </div>
      <input
        inputMode="decimal"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={saveQty}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
        disabled={!item.selected}
        aria-label={`Quantity of ${item.description}`}
        className="w-20 sm:w-24 px-3 py-2 text-base text-right border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-brand disabled:opacity-50"
      />
      <button
        type="button"
        onClick={remove}
        disabled={busy}
        title="Remove from this PO"
        aria-label={`Remove ${item.description}`}
        className="w-10 h-10 shrink-0 inline-flex items-center justify-center rounded-lg text-neutral-400 hover:text-red-600 hover:bg-neutral-100 dark:hover:bg-white/5 disabled:opacity-50"
      >
        <X size={18} />
      </button>
    </li>
  )
}

function SentLine({ item }) {
  const pending = Math.max(0, item.quantity - item.received)
  const done = pending === 0
  return (
    <li className="px-4 sm:px-5 py-3 flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="font-medium text-neutral-900 dark:text-neutral-100">{item.description}</p>
        <p className="text-xs text-neutral-500 mt-0.5"><StockCaption item={item} /></p>
      </div>
      <div className="text-right shrink-0 tabular-nums">
        <p className="font-semibold">
          <span className={done ? 'text-green-600 dark:text-green-400' : ''}>{formatQty(item.received)}</span>
          <span className="text-neutral-400 font-normal"> / {formatQty(item.quantity)}</span>
        </p>
        {!done && <p className="text-xs text-amber-600 dark:text-amber-400">{formatQty(pending)} pending</p>}
      </div>
    </li>
  )
}

function AddLine({ companyId, onAdded }) {
  const [options, setOptions] = useState(null)
  const [pick, setPick] = useState('')
  const [qty, setQty] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    getPOCompanyItems(companyId).then(r => { if (live) setOptions(r) })
    return () => { live = false }
  }, [companyId])

  async function add() {
    setBusy(true)
    setError('')
    const r = await addPOItem(pick, qty)
    setBusy(false)
    if (r.error) return setError(r.error)
    setPick('')
    setQty('')
    onAdded()
  }

  return (
    <div className="px-4 sm:px-5 py-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-white/[0.02]">
      <p className="text-sm font-medium mb-2">Add an item</p>
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="flex-1 min-w-0">
          <SearchableSelect
            options={(options || []).map(o => ({ value: o.inventoryId, label: `${o.name}  (stock ${formatQty(o.stock)})` }))}
            value={pick}
            onChange={setPick}
            placeholder={options ? 'Search this factory\'s items…' : 'Loading items…'}
            disabled={!options}
          />
        </div>
        <input
          inputMode="decimal"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          placeholder="Qty"
          aria-label="Quantity"
          className="sm:w-24 px-3 py-2.5 text-base border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-brand"
        />
        <button type="button" onClick={add} disabled={!pick || parsePOQuantity(qty) === undefined || busy} className={btnBrand}>
          <Plus size={18} /> {busy ? 'Adding…' : 'Add'}
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  )
}

function ReceiveModal({ po, items, warehouses, onClose, onDone }) {
  const defaultWh = warehouses.find(w => w.isDefault) || warehouses[0]
  const [warehouseId, setWarehouseId] = useState(defaultWh?.id || '')
  const [rows, setRows] = useState(() =>
    Object.fromEntries(items.map(i => {
      const pending = Math.max(0, i.quantity - i.received)
      return [i.id, { ticked: pending > 0, qty: pending > 0 ? String(pending) : '' }]
    }))
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function setRow(id, patch) {
    setRows(prev => ({ ...prev, [id]: { ...prev[id], ...patch } }))
  }

  const lines = items.filter(i => rows[i.id]?.ticked).map(i => ({ itemId: i.id, quantity: rows[i.id].qty }))
  const invalid = lines.some(l => parsePOQuantity(l.quantity) === undefined)

  async function save() {
    setBusy(true)
    setError('')
    const r = await receiveGoods(po.id, lines, warehouses.length > 1 ? warehouseId : null)
    setBusy(false)
    if (r.error) return setError(r.error)
    onDone()
  }

  return (
    <Modal onClose={onClose} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl p-5 sm:p-6 w-full max-w-lg max-h-[90dvh] overflow-y-auto">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">Receive goods · {po.po_number}</h2>
          <p className="text-sm text-neutral-500 mt-0.5">Tick what arrived and how much. It&apos;s added to stock straight away.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="w-11 h-11 -mr-2 -mt-2 inline-flex items-center justify-center rounded-lg hover:bg-neutral-100 dark:hover:bg-white/5">
          <X size={20} />
        </button>
      </div>

      {warehouses.length > 1 && (
        <div className="mb-4">
          <label className="block text-sm font-medium mb-1">Into warehouse</label>
          <select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className={inputClass}>
            {warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </div>
      )}

      <ul className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-xl">
        {items.map(i => {
          const pending = Math.max(0, i.quantity - i.received)
          const row = rows[i.id]
          return (
            <li key={i.id} className="px-3 py-2.5 flex items-center gap-3">
              <input
                type="checkbox"
                checked={row.ticked}
                onChange={(e) => setRow(i.id, { ticked: e.target.checked, qty: e.target.checked && !row.qty ? String(pending || '') : row.qty })}
                aria-label={`Received ${i.description}`}
                className="w-5 h-5 shrink-0 accent-[var(--color-brand)]"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">{i.description}</p>
                <p className="text-xs text-neutral-500">
                  {pending > 0 ? `${formatQty(pending)} pending of ${formatQty(i.quantity)}` : `All ${formatQty(i.quantity)} received`}
                </p>
              </div>
              <input
                inputMode="decimal"
                value={row.qty}
                onChange={(e) => setRow(i.id, { qty: e.target.value, ticked: e.target.value.trim() !== '' })}
                placeholder="0"
                aria-label={`Quantity received of ${i.description}`}
                className="w-20 px-3 py-2 text-base text-right border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-brand"
              />
            </li>
          )
        })}
      </ul>

      {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 mt-5">
        <button type="button" onClick={onClose} className="px-5 min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 font-medium">Cancel</button>
        <button type="button" onClick={save} disabled={busy || lines.length === 0 || invalid} className={btnBrand}>
          {busy ? 'Saving…' : `Add ${lines.length} item${lines.length === 1 ? '' : 's'} to stock`}
        </button>
      </div>
    </Modal>
  )
}
