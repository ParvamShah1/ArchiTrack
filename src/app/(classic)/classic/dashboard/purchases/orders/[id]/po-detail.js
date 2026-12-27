'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { X, Send, PackageCheck, Ban, Lock, Plus, FileText, FileDown } from 'lucide-react'
import SearchableSelect from '@/classic/components/searchable-select'
import { PO_STATUS, PO_NOTES_MAX, poDate, poMessage, parsePOQuantity, groupByType, poSupplierName } from '@/lib/purchase-orders'
import { formatQty } from '@/lib/stock-levels'
import { formatDate } from '@/lib/utils'
import { buildPOPdf, poPdfFilename } from '@/lib/po-pdf'
import {
  updatePOItem,
  removePOItem,
  updatePONotes,
  sendPurchaseOrder,
  closePurchaseOrder,
  cancelPurchaseOrder,
  addPOItem,
  getPOItemOptions,
  setPOSupplier,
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

export default function PODetail({ po, items: initialItems, bills, receipts, creditors, businessName, letterhead }) {
  const router = useRouter()
  const [items, setItems] = useState(initialItems)
  const [notes, setNotes] = useState(po.notes || '')
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  // Sharing a file (PDF → WhatsApp via the share sheet) works only on some
  // devices, mostly phones. Detected after mount so SSR and hydration match.
  const [canShareFiles, setCanShareFiles] = useState(false)
  useEffect(() => {
    const ok = typeof navigator !== 'undefined' && !!navigator.canShare
    setCanShareFiles(ok)
    // Load jspdf early so the share sheet opens right after the tap
    if (ok) import('jspdf').catch(() => {})
  }, [])

  const isDraft = po.status === 'draft'
  const isOpenSent = po.status === 'sent' || po.status === 'partly_received'
  const ticked = items.filter(i => i.selected)
  const pendingTotal = ticked.reduce((s, i) => s + Math.max(0, i.quantity - i.received), 0)
  const anyReceived = items.some(i => i.received > 0)
  const supplierName = poSupplierName(po)
  const needsSupplier = isDraft && !po.creditor_id

  function patchItem(id, patch) {
    setItems(prev => prev.map(i => (i.id === id ? { ...i, ...patch } : i)))
  }

  async function saveNotes() {
    if ((po.notes || '') === notes.trim()) return
    const r = await updatePONotes(po.id, notes)
    if (r.error) setError(r.error)
  }

  async function changeSupplier(creditorId) {
    if (!creditorId || creditorId === po.creditor_id) return
    setBusy('supplier')
    setError('')
    const r = await setPOSupplier(po.id, creditorId)
    setBusy(null)
    if (r.error) return setError(r.error)
    if (r.merged) router.push(`/dashboard/purchases/orders/${r.id}`)
    else router.refresh()
  }

  async function send() {
    if (needsSupplier) return setError('Choose the supplier first')
    if (ticked.length === 0) return setError('Tick at least one item to order')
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

  /**
   * The PO as a PDF. Phones: the share sheet (pick WhatsApp and the supplier).
   * Elsewhere: WhatsApp opens with the message and the PDF is downloaded to
   * attach. A draft is marked sent unless the share sheet was closed.
   */
  async function sendPdf({ markSent }) {
    if (markSent && needsSupplier) return setError('Choose the supplier first')
    if (ticked.length === 0) return setError('Tick at least one item to order')
    setError('')
    setInfo('')
    // Open WhatsApp in the tap itself, before any await, so it isn't blocked
    if (!canShareFiles) openWhatsApp(poMessage({ businessName, po, lines: ticked, notes }))
    setBusy('pdf')
    const filename = poPdfFilename(po)
    let downloaded = false
    try {
      const pdf = await buildPOPdf({ letterhead: letterhead || { businessName }, po, lines: ticked, notes })
      const file = canShareFiles ? new File([pdf.output('blob')], filename, { type: 'application/pdf' }) : null
      if (file && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: filename, text: `${po.po_number} · ${businessName || ''}`.trim() })
        } catch (err) {
          if (err?.name === 'AbortError') {
            setBusy(null)
            return
          }
          pdf.save(filename)
          downloaded = true
        }
      } else {
        pdf.save(filename)
        downloaded = true
      }
    } catch (err) {
      console.error('PO PDF failed:', err)
      setBusy(null)
      return setError('Could not make the PDF. Please try again.')
    }
    if (downloaded) setInfo(`${filename} downloaded. Attach it in the WhatsApp chat${canShareFiles ? ' with the supplier' : ' that just opened'}.`)
    if (!markSent) return setBusy(null)
    await updatePONotes(po.id, notes)
    const r = await sendPurchaseOrder(po.id)
    setBusy(null)
    if (r.error) return setError(`PDF made, but the PO wasn't marked sent: ${r.error}`)
    router.refresh()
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
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand flex items-center gap-3 flex-wrap">
            {po.po_number}
            <span className={`inline-flex px-2.5 py-1 rounded-full text-sm font-medium ${status?.className}`}>{status?.label}</span>
          </h1>
          {isDraft ? (
            <div className="mt-2 max-w-sm">
              <label className="block text-sm text-neutral-600 dark:text-neutral-400 mb-1">
                Supplier {needsSupplier && <span className="text-amber-600 dark:text-amber-400">— choose one to send</span>}
              </label>
              <SearchableSelect
                options={creditors.map(c => ({ value: c.id, label: c.name }))}
                value={po.creditor_id || ''}
                onChange={changeSupplier}
                placeholder="Choose a supplier…"
                disabled={busy === 'supplier'}
                searchInPanel
              />
            </div>
          ) : (
            <p className="text-neutral-600 dark:text-neutral-400 mt-1">
              To <b className="text-neutral-900 dark:text-neutral-100">{supplierName}</b>
              {po.sent_at && ` · sent ${poDate(po.sent_at)}`}
            </p>
          )}
          {isDraft && po.auto_created && <p className="text-xs text-neutral-500 mt-1">Made automatically from low stock</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {isDraft && (
            <>
              <button type="button" onClick={() => sendPdf({ markSent: true })} disabled={!!busy || ticked.length === 0 || needsSupplier} className={btnBrand}>
                <FileDown size={18} /> {busy === 'pdf' ? 'Making PDF…' : 'Send PDF'}
              </button>
              <button type="button" onClick={send} disabled={!!busy || ticked.length === 0 || needsSupplier} className={btnOutline}>
                <Send size={18} /> {busy === 'send' ? 'Sending…' : 'Send as text'}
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
              {po.creditor_id ? (
                <Link href={`/dashboard/purchases/create?po=${po.id}`} className={btnBrand}>
                  <PackageCheck size={18} /> Receive goods
                </Link>
              ) : null}
              <button type="button" onClick={() => sendPdf({ markSent: false })} disabled={!!busy || ticked.length === 0} className={btnOutline}>
                <FileDown size={18} /> {busy === 'pdf' ? 'Making PDF…' : 'Send PDF again'}
              </button>
              <button type="button" onClick={() => openWhatsApp(poMessage({ businessName, po, lines: ticked, notes }))} className={btnOutline}>
                <Send size={18} /> Send text again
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
                  onClick={() => run('cancel', () => cancelPurchaseOrder(po.id), `Cancel ${po.po_number}? Tell the supplier too.`)}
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
      {info && <p className="text-sm text-green-700 dark:text-green-400">{info}</p>}

      {/* Lines, grouped by product type. No overflow-hidden here: it would clip
          the "Add an item" dropdown at the card's edge. */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl">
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
          groupByType(items).map(([type, group]) => (
            <div key={type}>
              <p className="px-4 sm:px-5 pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500 bg-neutral-50/60 dark:bg-white/[0.02]">{type}</p>
              <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {group.map(i => (
                  isDraft
                    ? <DraftLine key={i.id} item={i} onPatch={(p) => patchItem(i.id, p)} onRemoved={() => setItems(prev => prev.filter(x => x.id !== i.id))} onError={setError} />
                    : <SentLine key={i.id} item={i} />
                ))}
              </ul>
            </div>
          ))
        )}
        {isDraft && <AddLine poId={po.id} hasSupplier={!!po.creditor_id} onAdded={() => router.refresh()} />}
      </div>

      {/* Notes */}
      {(isDraft || isOpenSent || po.notes) && (
        <div>
          <label className="block text-sm font-medium mb-1">Note for the supplier</label>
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

      {/* Goods received: purchase bills made from this PO (and older direct receipts) */}
      {(bills.length > 0 || receipts.length > 0) && (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
          <p className="px-4 sm:px-5 py-3 border-b border-neutral-200 dark:border-neutral-800 text-sm font-medium">Goods received</p>
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800 text-sm">
            {bills.map(b => (
              <li key={b.id}>
                <Link href={`/dashboard/purchases/${b.id}`} className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-neutral-50 dark:hover:bg-white/5">
                  <span className="flex items-center gap-2 min-w-0">
                    <FileText size={16} className="shrink-0 text-neutral-400" />
                    <span className="truncate">Purchase bill {b.number ? `#${b.number}` : ''} · {formatDate(b.date)}</span>
                    {b.ratesPending && (
                      <span className="shrink-0 inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400">Rates pending</span>
                    )}
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">₹{b.total.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                </Link>
              </li>
            ))}
            {receipts.map(r => (
              <li key={r.id} className="px-4 sm:px-5 py-2.5 flex justify-between gap-3">
                <span className="truncate">{items.find(i => i.id === r.itemId)?.description || 'Item'}</span>
                <span className="shrink-0 text-neutral-500"><b className="text-neutral-900 dark:text-neutral-100">+{formatQty(r.quantity)}</b> · {poDate(r.receivedAt)}</span>
              </li>
            ))}
          </ul>
        </div>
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

function AddLine({ poId, hasSupplier, onAdded }) {
  const [options, setOptions] = useState(null)
  const [pick, setPick] = useState('')
  const [qty, setQty] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    getPOItemOptions(poId).then(r => { if (live) setOptions(r) })
    return () => { live = false }
  }, [poId])

  async function add() {
    setBusy(true)
    setError('')
    const r = await addPOItem(pick, qty, poId)
    setBusy(false)
    if (r.error) return setError(r.error)
    setPick('')
    setQty('')
    onAdded()
  }

  return (
    <div className="px-4 sm:px-5 py-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-white/[0.02] rounded-b-2xl">
      <p className="text-sm font-medium">Add an item</p>
      <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-2">
        {hasSupplier ? 'Only this supplier\u2019s items are listed.' : 'Choose the supplier to see only their items.'} Set who supplies what in{' '}
        <Link href="/dashboard/purchases/orders/suppliers" className="text-brand underline">Suppliers</Link>.
      </p>
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="flex-1 min-w-0">
          <SearchableSelect
            options={(options || []).map(o => ({ value: o.inventoryId, label: `${o.name}  (stock ${formatQty(o.stock)})` }))}
            value={pick}
            onChange={setPick}
            placeholder={!options ? 'Loading items…' : options.length ? 'Search stock item…' : 'No items set for this supplier yet'}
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
