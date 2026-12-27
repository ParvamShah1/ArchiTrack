'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import SearchableSelect from '@/components/searchable-select'
import ScreenHeader from '@/components/ui/screen-header'
import { PO_STATUS, PO_NOTES_MAX, poMessage, parsePOQuantity, groupByType, poSupplierName } from '@/lib/purchase-orders'
import { formatQty } from '@/lib/stock-levels'
import { BTN_CELL, BTN_CELL_DANGER, BTN_DANGER_SOFT, BTN_GRID, BTN_SOFT, STEPPER_INPUT, Stepper, rupees, shortDate } from '@/components/purchases/ui'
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

// Status as a coloured word under the title
const STATUS_WORDS = {
  draft: 'draft',
  sent: 'waiting for goods',
  partly_received: 'partly received',
  received: 'received',
  closed: 'closed',
  cancelled: 'cancelled',
}
const STATUS_CLASS = {
  sent: 'status-warn',
  partly_received: 'status-warn',
  received: 'status-ok',
  cancelled: 'status-bad',
}

function openWhatsApp(text) {
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank')
}

export default function PODetail({ po, items: initialItems, bills, receipts, creditors, businessName, letterhead, back = '/dashboard/purchases/orders', search = null, panel = false }) {
  const router = useRouter()
  const [items, setItems] = useState(initialItems)
  const [notes, setNotes] = useState(po.notes || '')
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [adding, setAdding] = useState(initialItems.length === 0)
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
  const sendDisabled = !!busy || ticked.length === 0 || needsSupplier

  const sub = (
    <>
      {!panel && (po.creditor_id || !isDraft) && `${supplierName}, `}
      <span className={STATUS_CLASS[po.status] || ''}>{isDraft && !po.creditor_id ? 'Draft' : STATUS_WORDS[po.status] || status?.label}</span>
      {!isDraft && po.sent_at && `, sent ${shortDate(po.sent_at)}`}
    </>
  )

  const supplierField = isDraft && (
    <div>
      <label className="field-label">
        Supplier {needsSupplier && <span className="status-warn">(choose one to send)</span>}
      </label>
      <SearchableSelect
        options={creditors.map(c => ({ value: c.id, label: c.name }))}
        value={po.creditor_id || ''}
        onChange={changeSupplier}
        placeholder="Choose a supplier…"
        disabled={busy === 'supplier'}
        searchInPanel
      />
      {po.auto_created && <p className="page-sub mt-1.5">Made automatically from low stock</p>}
    </div>
  )

  return (
    <div className={panel ? 'p-5' : ''}>
      {panel ? (
        <div className="mb-4">
          <h2 className="text-[17px] max-md:text-[15px] font-semibold">
            <Link href={`/dashboard/purchases/orders/${po.id}`} className="hover:underline underline-offset-[3px]">
              {po.po_number}{po.creditor_id || !isDraft ? ` to ${supplierName}` : ''}
            </Link>
          </h2>
          {!isDraft && <p className="page-sub first-letter:uppercase">{sub}</p>}
        </div>
      ) : (
        <ScreenHeader back={back} backLabel="Back to purchase orders" title={po.po_number} sub={sub}>{search}</ScreenHeader>
      )}

      <div className={`flex flex-col gap-4 ${panel ? '' : 'md:max-w-3xl'}`}>
        {isOpenSent && po.creditor_id && (
          <Link href={`/dashboard/purchases/create?po=${po.id}`} className={`btn btn-primary btn-lg w-full !h-14 max-md:!h-[46px] ${panel ? '' : 'md:w-auto md:self-start'}`}>
            Receive goods
          </Link>
        )}

        {needsSupplier && supplierField}

        {error && <p className="status-bad" role="alert">{error}</p>}
        {info && <p className="status-ok" role="status">{info}</p>}

        {/* Lines, grouped by product type. No overflow-hidden here: it would clip
            the "Add an item" dropdown at the card's edge. */}
        <section className="flex flex-col gap-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="section-title">{isDraft ? 'Items' : 'Items received'}</h2>
            <span className="page-sub tabular-nums">
              {isDraft
                ? `${ticked.length} of ${items.length} ticked, ${formatQty(ticked.reduce((s, i) => s + (i.quantity || 0), 0))} qty`
                : `${ticked.length} item${ticked.length === 1 ? '' : 's'}${isOpenSent ? `, ${formatQty(pendingTotal)} pending` : ''}`}
            </span>
          </div>
          <div className="card">
            {items.length === 0 ? (
              <p className="muted px-4 py-5">No items yet.</p>
            ) : (
              groupByType(items).map(([type, group], _, all) => (
                <div key={type} className="px-4 border-b border-neutral-100 dark:border-neutral-800 last:border-b-0">
                  {all.length > 1 && <p className="pt-3 text-[15px] max-md:text-[13px] font-medium muted">{type}</p>}
                  <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {group.map(i => (
                      isDraft
                        ? <DraftLine key={i.id} item={i} onPatch={(p) => patchItem(i.id, p)} onRemoved={() => setItems(prev => prev.filter(x => x.id !== i.id))} onError={setError} />
                        : <SentLine key={i.id} item={i} />
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        </section>

        {isDraft && (adding
          ? <AddLine poId={po.id} hasSupplier={!!po.creditor_id} narrow={panel} onAdded={() => router.refresh()} />
          : <button type="button" onClick={() => setAdding(true)} className={`${BTN_SOFT} w-full`}>Add an item</button>
        )}

        {/* Notes */}
        {(isDraft || isOpenSent || po.notes) && (
          <div>
            <label htmlFor="po-notes" className="field-label">Note for the supplier (optional)</label>
            <textarea
              id="po-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={saveNotes}
              disabled={!(isDraft || isOpenSent)}
              maxLength={PO_NOTES_MAX}
              rows={isDraft ? 3 : 2}
              placeholder="Deliver to the back godown"
              className="field resize-none"
            />
          </div>
        )}

        {!needsSupplier && supplierField}

        {/* Goods received: purchase bills made from this PO (and older direct receipts) */}
        {(bills.length > 0 || receipts.length > 0) && (
          <section className="flex flex-col gap-2.5">
            <h2 className="section-title">Goods received</h2>
            <div className="list-card">
              {bills.map(b => (
                <Link key={b.id} href={`/dashboard/purchases/${b.id}`} className="row">
                  <span className="flex-1 min-w-0 flex flex-col gap-px">
                    <span className="row-title">Purchase bill {b.number ? `#${b.number}` : ''}</span>
                    <span className="row-sub">
                      {shortDate(b.date)}
                      {b.ratesPending && <span className="status-warn">, rates pending</span>}
                    </span>
                  </span>
                  <span className="row-value shrink-0">{rupees(b.total)}</span>
                </Link>
              ))}
              {receipts.map(r => (
                <div key={r.id} className="row">
                  <span className="flex-1 min-w-0 flex flex-col gap-px">
                    <span className="row-title">{items.find(i => i.id === r.itemId)?.description || 'Item'}</span>
                    <span className="row-sub">{shortDate(r.receivedAt)}</span>
                  </span>
                  <span className="row-value shrink-0">+{formatQty(r.quantity)}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Actions */}
        {isDraft && (
          <div className={`flex flex-col gap-4 ${panel ? '' : 'md:flex-row md:flex-wrap md:gap-2.5'}`}>
            <button type="button" onClick={() => sendPdf({ markSent: true })} disabled={sendDisabled} className="btn btn-primary btn-lg !h-14 max-md:!h-[46px]">
              {busy === 'pdf' ? 'Making PDF…' : 'Send PDF on WhatsApp'}
            </button>
            <button type="button" onClick={send} disabled={sendDisabled} className={`${BTN_SOFT} ${panel ? '' : 'md:h-14'}`}>
              {busy === 'send' ? 'Sending…' : 'Send as text'}
            </button>
            <button
              type="button"
              onClick={() => run('cancel', () => cancelPurchaseOrder(po.id), 'Discard this draft? Its items won\'t be added to a PO automatically until they are restocked.')}
              disabled={!!busy}
              className={`${BTN_DANGER_SOFT} ${panel ? '' : 'md:h-14'}`}
            >
              Discard order
            </button>
          </div>
        )}
        {isOpenSent && (
          <div className={BTN_GRID}>
            <button type="button" onClick={() => sendPdf({ markSent: false })} disabled={!!busy || ticked.length === 0} className={BTN_CELL}>
              {busy === 'pdf' ? 'Making PDF…' : 'Send PDF again'}
            </button>
            <button type="button" onClick={() => openWhatsApp(poMessage({ businessName, po, lines: ticked, notes }))} className={BTN_CELL}>
              Send text again
            </button>
            {anyReceived ? (
              <button
                type="button"
                onClick={() => run('close', () => closePurchaseOrder(po.id), `Close ${po.po_number}? The ${formatQty(pendingTotal)} still pending won't be expected any more, and those items can be ordered again.`)}
                disabled={!!busy}
                className={BTN_CELL}
              >
                Close order
              </button>
            ) : (
              <button
                type="button"
                onClick={() => run('cancel', () => cancelPurchaseOrder(po.id), `Cancel ${po.po_number}? Tell the supplier too.`)}
                disabled={!!busy}
                className={BTN_CELL_DANGER}
              >
                Cancel order
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function StockCaption({ item }) {
  if (item.stock == null) return null
  return (
    <span>
      {formatQty(item.stock)} in stock
      {item.lowLevel != null && `, level ${formatQty(item.lowLevel)}`}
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

  async function saveQty(value = text) {
    if (value.trim() === String(item.quantity)) return
    const q = parsePOQuantity(value)
    if (q === undefined) { setText(String(item.quantity)); return onError('Enter a quantity above 0') }
    const r = await updatePOItem(item.id, { quantity: value })
    if (r.error) { setText(String(item.quantity)); return onError(r.error) }
    onPatch({ quantity: q })
    onError('')
  }

  // One tap, one save: the buttons wait for it, so taps can't overtake each other
  async function step(by) {
    const next = String(Math.round(((parsePOQuantity(text) ?? item.quantity) + by) * 100) / 100)
    if (parsePOQuantity(next) === undefined) return
    setText(next)
    setBusy(true)
    await saveQty(next)
    setBusy(false)
  }

  async function remove() {
    setBusy(true)
    const r = await removePOItem(item.id)
    setBusy(false)
    if (r.error) return onError(r.error)
    onRemoved()
  }

  return (
    <li className={`py-2 flex items-center gap-1.5 min-h-[72px] max-md:min-h-[58px] ${item.selected ? '' : 'opacity-60'}`}>
      <label className="grid place-items-center w-11 h-11 -ml-2.5 shrink-0 cursor-pointer">
        <input
          type="checkbox"
          checked={item.selected}
          onChange={toggle}
          aria-label={`Order ${item.description}`}
          className="w-6 h-6 accent-[var(--color-brand)]"
        />
      </label>
      <div className="min-w-0 flex-1 flex flex-col gap-px -ml-1">
        <span className={`row-title ${item.selected ? '' : 'line-through'}`}>{item.description}</span>
        <span className="row-sub tabular-nums"><StockCaption item={item} /></span>
        <button
          type="button"
          onClick={remove}
          disabled={busy}
          title="Remove from this PO"
          aria-label={`Remove ${item.description}`}
          className="self-start min-h-[32px] -mb-1 text-[15px] max-md:text-[13px] font-semibold muted underline underline-offset-[3px] disabled:opacity-50"
        >
          Remove
        </button>
      </div>
      <Stepper
        name={item.description}
        onLess={() => step(-1)}
        onMore={() => step(1)}
        lessDisabled={busy || !item.selected || (parsePOQuantity(text) ?? item.quantity) <= 1}
        moreDisabled={busy || !item.selected}
      >
        <input
          inputMode="decimal"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => saveQty()}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
          disabled={!item.selected}
          aria-label={`Quantity of ${item.description}`}
          className={STEPPER_INPUT}
        />
      </Stepper>
    </li>
  )
}

function SentLine({ item }) {
  const pending = Math.max(0, item.quantity - item.received)
  const done = pending === 0
  return (
    <li className="py-2.5 flex items-center gap-3 min-h-[64px] max-md:min-h-[54px]">
      <div className="min-w-0 flex-1 flex flex-col gap-px">
        <span className="row-title">{item.description}</span>
        <span className="row-sub tabular-nums"><StockCaption item={item} /></span>
      </div>
      <div className="shrink-0 flex flex-col items-end text-right tabular-nums">
        <span className={`row-value ${done ? 'status-ok' : ''}`}>{formatQty(item.received)} of {formatQty(item.quantity)}</span>
        {!done && <span className="text-[15px] max-md:text-[13px] status-warn">{formatQty(pending)} pending</span>}
      </div>
    </li>
  )
}

function AddLine({ poId, hasSupplier, narrow, onAdded }) {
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
    <div className="card p-4">
      <p className="row-title">Add an item</p>
      <p className="row-sub mb-2.5">
        {hasSupplier ? 'Only this supplier\u2019s items are listed.' : 'Choose the supplier to see only their items.'} Set who supplies what in{' '}
        <Link href="/dashboard/purchases/orders/suppliers" className="link">Suppliers</Link>.
      </p>
      <div className={`flex flex-col gap-2.5 ${narrow ? '' : 'md:flex-row'}`}>
        <div className="flex-1 min-w-0">
          <SearchableSelect
            options={(options || []).map(o => ({ value: o.inventoryId, label: `${o.name}  (stock ${formatQty(o.stock)})` }))}
            value={pick}
            onChange={setPick}
            placeholder={!options ? 'Loading items…' : options.length ? 'Search stock item…' : 'No items set for this supplier yet'}
            disabled={!options}
          />
        </div>
        <div className="flex gap-2.5">
          <input
            inputMode="decimal"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder="Qty"
            aria-label="Quantity"
            className={`field flex-1 min-w-0 tabular-nums ${narrow ? '' : 'md:!w-24 md:flex-none'}`}
          />
          <button type="button" onClick={add} disabled={!pick || parsePOQuantity(qty) === undefined || busy} className="btn btn-secondary h-[54px] max-md:h-[46px] shrink-0">
            <Plus size={20} /> {busy ? 'Adding…' : 'Add'}
          </button>
        </div>
      </div>
      {error && <p className="mt-2 status-bad">{error}</p>}
    </div>
  )
}
