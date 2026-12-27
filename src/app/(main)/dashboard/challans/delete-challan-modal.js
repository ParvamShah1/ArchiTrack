'use client'

import { useState } from 'react'
import Modal from '@/components/modal'
import { deleteChallan } from '@/app/actions/challans'
import { fullPanel, softBtn, softDangerBtn } from './styles'
import { DialogHeader, ToggleCard } from './ui'

/**
 * "Delete challan 1248?", shared by the challans list and the challan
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
    <Modal onClose={() => { if (!busy) onClose() }} panelClassName={fullPanel}>
      <div className="flex flex-col gap-4">
        <DialogHeader title={`Delete challan ${number}?`} onBack={onClose} disabled={busy} />
        <p className="muted">This cannot be undone.</p>
        <ToggleCard
          title="Put the stock back"
          hint="Adds the quantities back to the warehouse they came from. Leave it off if the goods were delivered."
          checked={restoreStock}
          onChange={setRestoreStock}
          disabled={busy}
        />
        {error && <p role="alert" className="status-bad">{error}</p>}
        <button type="button" onClick={confirmDelete} disabled={busy} className={`${softDangerBtn} h-[50px] max-md:h-[44px] text-[17px] max-md:text-[15px] w-full`}>
          {busy ? 'Deleting…' : 'Delete'}
        </button>
        <button type="button" onClick={onClose} disabled={busy} className={`${softBtn} h-[50px] max-md:h-[44px] text-[17px] max-md:text-[15px] w-full`}>
          Keep it
        </button>
      </div>
    </Modal>
  )
}
