'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, Sparkles, ChevronRight, X, Truck } from 'lucide-react'
import Modal from '@/components/modal'
import SearchableSelect from '@/components/searchable-select'
import POItemSearch from './po-item-search'
import { PO_STATUS, poDate } from '@/lib/purchase-orders'
import { formatQty } from '@/lib/stock-levels'
import { makePOsFromLowStock, setPOAutoCreate, createPurchaseOrder } from '@/app/actions/purchase-orders'

const BASE = '/dashboard/purchases/orders'

const TABS = [
  { key: 'drafts', label: 'Drafts' },
  { key: 'sent', label: 'Sent' },
  { key: 'done', label: 'Done' },
]

export default function POList({ tab, orders, counts, creditors, isOwner, autoCreate, stockAlertsOn }) {
  const router = useRouter()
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

  return (
    <div className="space-y-4">
      {/* Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex flex-wrap gap-2 flex-1">
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl bg-brand text-brand-contrast font-medium hover:bg-brand-dark transition-colors"
          >
            <Plus size={18} /> New PO
          </button>
          {stockAlertsOn && (
            <button
              type="button"
              onClick={makeFromLowStock}
              disabled={busy === 'make'}
              className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 font-medium hover:bg-neutral-100 dark:hover:bg-white/5 disabled:opacity-50"
            >
              <Sparkles size={18} /> {busy === 'make' ? 'Making…' : 'Make PO from low stock'}
            </button>
          )}
          <Link
            href={`${BASE}/suppliers`}
            className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 font-medium hover:bg-neutral-100 dark:hover:bg-white/5"
          >
            <Truck size={18} /> Suppliers
          </Link>
        </div>
        {stockAlertsOn && (
          <label className={`inline-flex items-center gap-3 min-h-[44px] px-1 text-sm ${isOwner ? '' : 'opacity-70'}`}>
            <button
              type="button"
              role="switch"
              aria-checked={autoCreate}
              onClick={toggleAuto}
              disabled={!isOwner || busy === 'auto'}
              title={isOwner ? '' : 'Only the owner can change this'}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${autoCreate ? 'bg-brand' : 'bg-neutral-300 dark:bg-neutral-700'} disabled:cursor-not-allowed`}
            >
              <span className={`inline-block h-5 w-5 mt-0.5 rounded-full bg-white shadow transition-transform ${autoCreate ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
            </button>
            <span>
              <span className="font-medium text-neutral-900 dark:text-neutral-100">Create POs automatically</span>
              <span className="block text-xs text-neutral-500">Low-stock items go into draft POs by themselves</span>
            </span>
          </label>
        )}
      </div>

      {message && <p className="text-sm text-neutral-700 dark:text-neutral-300">{message}</p>}

      {/* While an item is searched, its POs take the place of the tabs and list */}
      <POItemSearch>
      {/* Tabs */}
      <div className="inline-flex p-1 rounded-xl bg-neutral-100 dark:bg-white/5">
        {TABS.map(t => (
          <Link
            key={t.key}
            href={`${BASE}?tab=${t.key}`}
            className={`inline-flex items-center gap-2 px-4 min-h-[40px] rounded-lg text-sm font-medium transition-colors ${
              tab === t.key ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-sm' : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            {t.label}
            {counts?.[t.key] > 0 && <span className="text-neutral-500 font-normal">{counts[t.key]}</span>}
          </Link>
        ))}
      </div>

      {/* List */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
        {orders.length === 0 ? (
          <p className="px-5 py-12 text-center text-neutral-500">
            {tab === 'drafts' ? 'No draft POs' : tab === 'sent' ? 'No POs waiting for goods' : 'No finished POs yet'}
          </p>
        ) : (
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {orders.map(o => (
              <li key={o.id}>
                <Link href={`${BASE}/${o.id}`} className="flex items-center gap-3 px-4 sm:px-5 py-4 hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-neutral-900 dark:text-neutral-100 flex items-center gap-2 flex-wrap">
                      {o.poNumber} · <span className={o.noSupplier && o.status === 'draft' ? 'text-amber-600 dark:text-amber-400' : ''}>{o.supplierName}</span>
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${PO_STATUS[o.status]?.className}`}>
                        {PO_STATUS[o.status]?.label}
                      </span>
                      {o.autoCreated && o.status === 'draft' && <span className="text-xs text-neutral-500 font-normal">auto</span>}
                    </p>
                    <p className="text-sm text-neutral-500 mt-0.5">
                      {o.status === 'draft'
                        ? `${o.lineCount} of ${o.allLines} item${o.allLines === 1 ? '' : 's'} ticked · ${formatQty(o.ordered)} qty`
                        : `${o.lineCount} item${o.lineCount === 1 ? '' : 's'} · ${formatQty(o.received)} of ${formatQty(o.ordered)} received`}
                      {o.sentAt ? ` · sent ${poDate(o.sentAt)}` : ` · ${poDate(o.createdAt)}`}
                    </p>
                  </div>
                  <ChevronRight size={20} className="shrink-0 text-neutral-400" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      </POItemSearch>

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
    <Modal onClose={onClose} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl p-5 sm:p-6 w-full max-w-md max-h-[90dvh] overflow-visible">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">New PO</h2>
          <p className="text-sm text-neutral-500 mt-0.5">Pick the supplier. If they already have a draft, you&apos;ll continue that one.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="w-11 h-11 -mr-2 -mt-2 inline-flex items-center justify-center rounded-lg hover:bg-neutral-100 dark:hover:bg-white/5">
          <X size={20} />
        </button>
      </div>
      {creditors.length === 0 ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Add your suppliers in <Link href="/dashboard/creditors" className="text-brand underline">Creditors</Link> first.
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
      {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 mt-5">
        <button type="button" onClick={onClose} className="px-5 min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 font-medium">Cancel</button>
        <button type="button" onClick={create} disabled={!creditorId || busy} className="px-5 min-h-[44px] rounded-xl bg-brand text-brand-contrast font-medium disabled:opacity-50">
          {busy ? 'Opening…' : 'Continue'}
        </button>
      </div>
    </Modal>
  )
}
