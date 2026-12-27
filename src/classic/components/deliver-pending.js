'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Truck } from 'lucide-react'
import Modal from '@/classic/components/modal'
import { formatQty } from '@/lib/stock-levels'
import { deliverPending } from '@/app/actions/pending-items'

const btn = 'inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl font-medium transition-colors disabled:opacity-50'

/**
 * Deliver button for goods billed on a challan and still pending.
 * `line`: { id, description, remaining, stock, challanNumber }
 */
export default function DeliverPending({ line, onDelivered }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [qty, setQty] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const stock = Number(line.stock) || 0
  const most = Math.min(stock, line.remaining)
  const value = Number(qty)
  const valid = value > 0 && value <= most
  if (most <= 0) return null

  async function save(e) {
    e.preventDefault()
    e.stopPropagation()
    if (!valid || busy) return
    setBusy(true)
    setError('')
    let r
    try {
      r = await deliverPending(line.id, value)
    } catch {
      r = { error: 'Could not reach the server. Reload to see if it was saved before trying again.' }
    }
    setBusy(false)
    if (r.error) return setError(r.error)
    setOpen(false)
    onDelivered?.(line, value)
    router.refresh()
  }

  return (
    <>
      <button
        type="button"
        onClick={() => { setQty(String(most)); setError(''); setOpen(true) }}
        className={`${btn} bg-brand text-brand-contrast hover:bg-brand-dark`}
      >
        <Truck size={18} /> Deliver
      </button>
      {open && (
        <Modal onClose={() => { if (!busy) setOpen(false) }}>
          <form onSubmit={save}>
            <h2 className="text-lg font-bold">Deliver pending goods</h2>
            <p className="text-sm mt-1 break-words">{line.description}</p>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5 mb-4">
              {formatQty(line.remaining)} pending · {formatQty(stock)} in stock
            </p>
            <label className="block text-sm font-medium mb-1" htmlFor="deliver-qty">Quantity going out now</label>
            <input
              id="deliver-qty"
              type="number"
              inputMode="decimal"
              min="0"
              max={most}
              step="any"
              autoFocus
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="w-full px-3 py-2.5 text-base border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-brand"
            />
            <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
              Already billed on challan {line.challanNumber}. This takes the goods out of stock and doesn&apos;t bill them again.
            </p>
            {value > most && <p className="mt-2 text-sm text-red-600 dark:text-red-400">You can deliver up to {formatQty(most)}.</p>}
            {error && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
            <div className="flex justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={busy}
                className={`${btn} border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-white/5`}
              >
                Cancel
              </button>
              <button type="submit" disabled={busy || !valid} className={`${btn} bg-brand text-brand-contrast hover:bg-brand-dark`}>
                {busy ? 'Saving…' : 'Deliver'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
