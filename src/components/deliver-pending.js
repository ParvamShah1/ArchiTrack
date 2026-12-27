'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Modal from '@/components/modal'
import { formatQty } from '@/lib/stock-levels'
import { deliverPending } from '@/app/actions/pending-items'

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
        className="btn btn-primary btn-sm min-h-[44px] shrink-0"
      >
        Deliver
      </button>
      {open && (
        <Modal onClose={() => { if (!busy) setOpen(false) }}>
          <form onSubmit={save}>
            <h2 className="text-2xl max-md:text-[20px] font-semibold leading-tight tracking-tight">Deliver pending goods</h2>
            <p className="mt-2 break-words">{line.description}</p>
            <p className="muted mt-0.5 mb-4 tabular-nums">
              {formatQty(line.remaining)} pending · {formatQty(stock)} in stock
            </p>
            <label className="field-label" htmlFor="deliver-qty">Quantity going out now</label>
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
              className="field tabular-nums"
            />
            <p className="mt-2 text-[15px] max-md:text-[13px] muted">
              Already billed on challan {line.challanNumber}. This takes the goods out of stock and doesn&apos;t bill them again.
            </p>
            {value > most && <p className="mt-2 status-bad">You can deliver up to {formatQty(most)}.</p>}
            {error && <p role="alert" className="mt-2 status-bad">{error}</p>}
            <div className="flex justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={busy}
                className="btn btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" disabled={busy || !valid} className="btn btn-primary">
                {busy ? 'Saving…' : 'Deliver'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
