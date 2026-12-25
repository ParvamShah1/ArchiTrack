'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, ChevronRight, X } from 'lucide-react'
import Modal from '@/components/modal'
import SearchableSelect from '@/components/searchable-select'
import ScreenHeader from '@/components/ui/screen-header'
import { useCan } from '@/components/permissions-context'
import { PO_STATUS, poDate } from '@/lib/purchase-orders'
import { formatQty } from '@/lib/stock-levels'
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

function itemsLine(o) {
  return o.status === 'draft'
    ? `${o.lineCount} of ${o.allLines} item${o.allLines === 1 ? '' : 's'} ticked, ${formatQty(o.ordered)} qty`
    : `${o.lineCount} item${o.lineCount === 1 ? '' : 's'}, ${formatQty(o.received)} of ${formatQty(o.ordered)} received`
}

function dateLine(o) {
  return o.sentAt ? `sent ${poDate(o.sentAt)}` : poDate(o.createdAt)
}

export default function POList({ tab, orders, counts, creditors, isOwner, autoCreate, stockAlertsOn, tabs = null }) {
  const router = useRouter()
  const can = useCan()
  const [busy, setBusy] = useState(null)
  const [message, setMessage] = useState('')
  const [newOpen, setNewOpen] = useState(false)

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
      <ScreenHeader title="Purchase orders" sub={waiting > 0 ? `${waiting} waiting for goods` : undefined}>
        <button
          type="button"
          onClick={() => setNewOpen(true)}
          aria-label="New order"
          className="inline-grid place-items-center shrink-0 w-[46px] h-[46px] rounded-full bg-brand text-brand-contrast hover:bg-brand-dark transition-colors md:hidden"
        >
          <Plus size={24} />
        </button>
        <button type="button" onClick={() => setNewOpen(true)} className="btn btn-primary hidden md:inline-flex">
          <Plus size={20} /> New order
        </button>
      </ScreenHeader>

      {tabs}

      <div className="flex flex-col gap-4">
        <div className="chips" role="tablist" aria-label="Order status">
          {TABS.map(t => (
            <Link key={t.key} href={`${BASE}?tab=${t.key}`} role="tab" aria-selected={tab === t.key} className="chip">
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
                      {o.poNumber}, {dateLine(o)}{o.autoCreated && o.status === 'draft' ? ', from low stock' : ''}
                    </span>
                    <span className="row-sub tabular-nums">{itemsLine(o)}</span>
                  </span>
                  <span className={`shrink-0 text-[15px] ${STATUS_CLASS[o.status] || 'muted'}`}>{PO_STATUS[o.status]?.label}</span>
                  <ChevronRight size={20} className="shrink-0 muted" />
                </Link>
              ))}
            </div>

            {/* Computer: table */}
            <div className="card overflow-hidden hidden md:block">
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
                      <tr key={o.id}>
                        <td className="font-semibold whitespace-nowrap">
                          <Link href={`${BASE}/${o.id}`} className="hover:underline underline-offset-[3px]">{o.poNumber}</Link>
                        </td>
                        <td>
                          <Link href={`${BASE}/${o.id}`} className={o.noSupplier && o.status === 'draft' ? 'status-warn' : ''}>{o.supplierName}</Link>
                          {o.autoCreated && o.status === 'draft' && <span className="ml-2 muted text-[15px]">from low stock</span>}
                        </td>
                        <td className="whitespace-nowrap muted">{dateLine(o)}</td>
                        <td className="muted">{itemsLine(o)}</td>
                        <td className={`whitespace-nowrap ${STATUS_CLASS[o.status] || 'muted'}`}>{PO_STATUS[o.status]?.label}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {stockAlertsOn && (
          <button type="button" onClick={makeFromLowStock} disabled={busy === 'make'} className="btn btn-secondary w-full md:w-auto md:self-start">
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
              className="grid place-items-center shrink-0 w-[58px] h-11 disabled:cursor-not-allowed"
            >
              <span className={`relative block w-[58px] h-[34px] rounded-full transition-colors ${autoCreate ? 'bg-brand' : 'bg-neutral-300 dark:bg-neutral-700'}`}>
                <span className={`absolute top-[3px] left-[3px] w-7 h-7 rounded-full bg-white shadow transition-transform ${autoCreate ? 'translate-x-6' : ''}`} />
              </span>
            </button>
          </div>
        )}

        <div className="list-card md:max-w-xl">
          <Link href={`${BASE}/suppliers`} className="row">
            <span className="flex-1 row-title">Suppliers</span>
            <ChevronRight size={20} className="shrink-0 muted" />
          </Link>
          {stockAlertsOn && can('inventory.stock_alerts') && (
            <Link href="/dashboard/inventory/stock-alerts" className="row">
              <span className="flex-1 row-title">Low stock</span>
              <ChevronRight size={20} className="shrink-0 muted" />
            </Link>
          )}
        </div>
      </div>

      {newOpen && <NewPOModal creditors={creditors} onClose={() => setNewOpen(false)} />}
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
    <Modal onClose={onClose} panelClassName="bg-white dark:bg-neutral-900 rounded-[22px] p-5 md:p-6 w-full max-w-md max-h-[90dvh] overflow-visible">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h2 className="text-xl font-semibold">New order</h2>
          <p className="page-sub mt-0.5">Pick the supplier. If they already have a draft, you&apos;ll continue that one.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="btn-icon-plain -mr-2 -mt-2">
          <X size={22} />
        </button>
      </div>
      {creditors.length === 0 ? (
        <p className="muted">
          Add your suppliers in <Link href="/dashboard/creditors" className="link">Creditors</Link> first.
        </p>
      ) : (
        <SearchableSelect
          options={creditors.map(c => ({ value: c.id, label: c.name }))}
          value={creditorId}
          onChange={setCreditorId}
          placeholder="Choose a supplier…"
          searchInPanel
        />
      )}
      {error && <p className="mt-3 status-bad">{error}</p>}
      <div className="flex flex-col-reverse md:flex-row md:justify-end gap-2.5 mt-5">
        <button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button>
        <button type="button" onClick={create} disabled={!creditorId || busy} className="btn btn-primary">
          {busy ? 'Opening…' : 'Continue'}
        </button>
      </div>
    </Modal>
  )
}
