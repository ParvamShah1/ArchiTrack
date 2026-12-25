'use client'

import { useState } from 'react'
import Modal from '@/components/modal'
import { deleteChallan } from '@/app/actions/challans'

/**
 * "Delete challan 1248?" popup, shared by the challans list and the challan
 * screen. `onDeleted(result)` runs after the challan is gone.
 */
export default function DeleteChallanModal({ id, number, onClose, onDeleted }) {
  const [restoreStock, setRestoreStock] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function confirmDelete() {
    setBusy(true)
    setError('')
    const result = await deleteChallan(id, { restoreStock })
    if (result.error) {
      setBusy(false)
      return setError(result.error)
    }
    if (result.warning) alert(result.warning)
    onDeleted?.(result)
  }

  return (
    <Modal onClose={() => { if (!busy) onClose() }}>
      <h2 className="text-[22px] font-semibold leading-tight tracking-tight">Delete challan {number}?</h2>
      <p className="mt-1 muted">This cannot be undone.</p>
      <label className="mt-5 flex items-start gap-3 min-h-[44px] cursor-pointer">
        <input
          type="checkbox"
          checked={restoreStock}
          disabled={busy}
          onChange={(e) => setRestoreStock(e.target.checked)}
          className="mt-0.5 w-6 h-6 shrink-0 accent-[var(--color-brand)]"
        />
        <span>
          <span className="block text-[17px] font-semibold">Put the stock back</span>
          <span className="block text-[15px] muted">
            Adds this challan&apos;s quantities back to Inventory, in the warehouse they came from. Leave it off if the goods were delivered.
          </span>
        </span>
      </label>
      {error && <p role="alert" className="mt-3 status-bad">{error}</p>}
      <div className="mt-6 flex flex-col gap-2.5">
        <button type="button" onClick={confirmDelete} disabled={busy} className="btn btn-danger w-full">
          {busy ? 'Deleting…' : 'Delete'}
        </button>
        <button type="button" onClick={onClose} disabled={busy} className="btn btn-secondary w-full">
          Keep it
        </button>
      </div>
    </Modal>
  )
}
