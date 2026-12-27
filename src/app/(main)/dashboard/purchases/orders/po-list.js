'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import ScreenHeader from '@/components/ui/screen-header'
import { useCan } from '@/components/permissions-context'
import { PO_STATUS } from '@/lib/purchase-orders'
import { formatQty } from '@/lib/stock-levels'
import SupplierChoice from '@/components/purchases/supplier-choice'
import { useOpenBeside } from '@/components/purchases/open-row'
import { AddLabel, BTN_ADD, BTN_CELL, BTN_GRID, BTN_SOFT, LIST_HEADER, ROW_ON, Sheet, SwitchMark, shortDate } from '@/components/purchases/ui'
import { makePOsFromLowStock, setPOAutoCreate, createPurchaseOrder } from '@/app/actions/purchase-orders'

const BASE = '/dashboard/purchases/orders'

const TABS = [
  { key: 'drafts', label: 'Drafts' },
  { key: 'sent', label: 'Sent' },
  { key: 'done', label: 'Done' },
]

// Status as a coloured word
const STATUS_CLASS = {
  draft: 'muted font-semibold',
  sent: 'status-warn',
  partly_received: 'status-warn',
  received: 'status-ok',
  closed: 'muted font-semibold',
  cancelled: 'status-bad',
}

const items = (n) => `${n} item${n === 1 ? '' : 's'}`

function itemsLine(o) {
  return o.status === 'draft'
    ? `${o.lineCount} of ${items(o.allLines)} ticked, ${formatQty(o.ordered)} qty`
    : `${items(o.lineCount)}, ${formatQty(o.received)} of ${formatQty(o.ordered)} received`
}

// Phone, second line on the right: what is still open about the order
function openLine(o) {
  if (o.status === 'draft') return o.lineCount < o.allLines ? `${o.lineCount} of ${o.allLines} ticked` : ''
  if (o.status === 'sent' || o.status === 'partly_received') return `${formatQty(o.received)} of ${formatQty(o.ordered)} came`
  return PO_STATUS[o.status]?.label
}

export default function POList({ tab, orders, counts, creditors, isOwner, autoCreate, stockAlertsOn, search = null, selectedId = null, panel = null, startNew = false }) {
  const router = useRouter()
  const can = useCan()
  const [busy, setBusy] = useState(null)
  const [message, setMessage] = useState('')
  const [newOpen, setNewOpen] = useState(startNew)
  const { openId, isOpening, open } = useOpenBeside(selectedId)

  async function makeFromLowStock() {
    setBusy('make')
    setMessage('')
    const r = await makePOsFromLowStock()
    setBusy(null)
    if (r.error) return setMessage(r.error)
    setMessage(r.added ? `${r.added} item${r.added === 1 ? '' : 's'} added to draft POs` : 'Every low-stock item is already on a PO')
    if (tab !== 'drafts') router.push(`${BASE}?tab=drafts`)
    else router.refresh()
  }

  async function toggleAuto() {
    setBusy('auto')
    setMessage('')
    const r = await setPOAutoCreate(!autoCreate)
    setBusy(null)
    if (r.error) return setMessage(r.error)
    router.refresh()
  }

  const waiting = counts?.sent || 0

  return (
    <div>
      <div className={LIST_HEADER}>
        <ScreenHeader
          back="/dashboard/buy"
          backLabel="Back to Buy"
          title={waiting > 0 ? (
            <>
              <span className="md:hidden">Purchase orders</span>
              <span className="hidden md:inline">{waiting} order{waiting === 1 ? '' : 's'} waiting for goods</span>
            </>
          ) : 'Purchase orders'}
        >
          {search}
          <button type="button" onClick={() => setNewOpen(true)} aria-label="New order" className={BTN_ADD}>
            <AddLabel>New order</AddLabel>
          </button>
        </ScreenHeader>
      </div>

      <div className="flex flex-col gap-4">
        <div className="tabs" role="tablist" aria-label="Order status">
          {TABS.map(t => (
            <Link key={t.key} href={`${BASE}?tab=${t.key}`} role="tab" aria-selected={tab === t.key} className="tab">
              {t.label}
              {counts?.[t.key] > 0 && <span className="font-normal tabular-nums opacity-70">{counts[t.key]}</span>}
            </Link>
          ))}
        </div>

        {message && <p className="muted" role="status">{message}</p>}

        {orders.length === 0 ? (
          <p className="muted py-4">
            {tab === 'drafts' ? 'No draft orders.' : tab === 'sent' ? 'No orders waiting for goods.' : 'No finished orders yet.'}
          </p>
        ) : (
          <>
            {/* Phone: rows */}
            <div className="list-card md:hidden">
              {orders.map(o => (
                <Link key={o.id} href={`${BASE}/${o.id}`} className="row">
                  <span className="flex-1 min-w-0 flex flex-col gap-px">
                    <span className={`row-title ${o.noSupplier && o.status === 'draft' ? 'text-[#8A4B00] dark:text-[#F2B366]' : ''}`}>{o.supplierName}</span>
                    <span className="row-sub">
                      {o.poNumber}, {shortDate(o.sentAt || o.createdAt)}{o.autoCreated && o.status === 'draft' ? ', from low stock' : ''}
                    </span>
                  </span>
                  <span className="shrink-0 max-w-[46%] flex flex-col items-end text-right tabular-nums">
                    <span className="row-value">{items(o.lineCount)}</span>
                    {openLine(o) && <span className={`text-[15px] max-md:text-[13px] font-semibold ${STATUS_CLASS[o.status] || 'muted'}`}>{openLine(o)}</span>}
                  </span>
                </Link>
              ))}
            </div>

            {/* Computer: table, with the picked order beside it when there is room */}
            <div className={`hidden md:grid items-start gap-[18px] ${panel ? 'lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]' : ''}`}>
              <div className="card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>No.</th>
                        <th>Supplier</th>
                        <th>Date</th>
                        <th>Items</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map(o => (
                        <tr
                          key={o.id}
                          onClick={panel ? (e) => { if (!e.target.closest('a, button')) open(o.id) } : undefined}
                          className={panel ? `lg:cursor-pointer ${openId === o.id ? ROW_ON : ''}` : ''}
                        >
                          <td className="font-semibold whitespace-nowrap">
                            <Link href={`${BASE}/${o.id}`} className="hover:underline underline-offset-[3px]">{o.poNumber}</Link>
                          </td>
                          <td className={o.noSupplier && o.status === 'draft' ? 'status-warn' : ''}>
                            {/* Beside the list when there is room, else the order's own screen */}
                            <button type="button" onClick={() => open(o.id)} className="hidden lg:inline text-left">{o.supplierName}</button>
                            <Link href={`${BASE}/${o.id}`} className="lg:hidden">{o.supplierName}</Link>
                            {o.autoCreated && o.status === 'draft' && <span className="ml-2 muted font-normal text-[15px] max-md:text-[13px]">from low stock</span>}
                          </td>
                          <td className="whitespace-nowrap">{shortDate(o.sentAt || o.createdAt)}</td>
                          <td className="muted">{itemsLine(o)}</td>
                          <td className={`whitespace-nowrap ${STATUS_CLASS[o.status] || 'muted'}`}>{PO_STATUS[o.status]?.label}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              {panel && <section className={`card hidden lg:block lg:sticky lg:top-[142px] lg:max-h-[calc(100vh-160px)] lg:overflow-y-auto transition-opacity ${isOpening ? 'opacity-50' : ''}`}>{panel}</section>}
            </div>
          </>
        )}

        {stockAlertsOn && (
          <button type="button" onClick={makeFromLowStock} disabled={busy === 'make'} className={`${BTN_SOFT} w-full md:w-auto md:self-start`}>
            {busy === 'make' ? 'Making orders…' : 'Make orders from low stock'}
          </button>
        )}

        {stockAlertsOn && (
          <div className={`card flex items-center gap-3 px-4 py-3 md:max-w-xl ${isOwner ? '' : 'opacity-70'}`}>
            <span className="flex-1 min-w-0 flex flex-col gap-px">
              <span id="po-auto-label" className="row-title">Make orders automatically</span>
              <span className="row-sub">
                Low items go into draft orders by themselves{isOwner ? '' : '. Only the owner can change this'}
              </span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={autoCreate}
              aria-labelledby="po-auto-label"
              onClick={toggleAuto}
              disabled={!isOwner || busy === 'auto'}
              title={isOwner ? '' : 'Only the owner can change this'}
              className="grid place-items-center shrink-0 h-11 disabled:cursor-not-allowed"
            >
              <SwitchMark on={autoCreate} />
            </button>
          </div>
        )}

        <div className={BTN_GRID}>
          <Link href={`${BASE}/suppliers`} className={BTN_CELL}>Suppliers</Link>
          {stockAlertsOn && can('inventory.stock_alerts') && (
            <Link href="/dashboard/inventory/stock-alerts" className={BTN_CELL}>Low stock</Link>
          )}
          <Link href="/dashboard/purchases" className={BTN_CELL}>Purchase bills</Link>
        </div>
      </div>

      {newOpen && <NewPOModal creditors={creditors} onClose={() => { setNewOpen(false); if (startNew) window.history.replaceState(null, '', BASE) }} />}
    </div>
  )
}

function NewPOModal({ creditors, onClose }) {
  const router = useRouter()
  const [creditorId, setCreditorId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function create() {
    setBusy(true)
    setError('')
    const r = await createPurchaseOrder(creditorId)
    setBusy(false)
    if (r.error) return setError(r.error)
    router.push(`${BASE}/${r.id}`)
  }

  return (
    <Sheet
      title="New order"
      onClose={onClose}
      footer={
        <button type="button" onClick={create} disabled={!creditorId || busy} className="btn btn-primary btn-lg">
          {busy ? 'Opening…' : 'Continue'}
        </button>
      }
    >
      {creditors.length === 0 ? (
        <p className="muted">
          Add your suppliers in <Link href="/dashboard/creditors" className="link">Creditors</Link> first.
        </p>
      ) : (
        <>
          <SupplierChoice creditors={creditors} value={creditorId} onChange={setCreditorId} />
          <p className="muted">If they already have a draft, you&apos;ll continue that one.</p>
        </>
      )}
      {error && <p className="status-bad" role="alert">{error}</p>}
    </Sheet>
  )
}
