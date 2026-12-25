'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { setSignedCopyReceived } from '@/app/actions/challans'
import DeleteChallanModal from '../delete-challan-modal'

/** "Signed copy" row on the challan screen; the button flips it (needs challans.edit). */
export function SignedCopyRow({ challanId, received, canEdit }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function toggle() {
    setBusy(true)
    const result = await setSignedCopyReceived(challanId, !received)
    setBusy(false)
    if (result.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  return (
    <div className="row">
      <span className="flex-1 min-w-0 flex flex-col gap-px">
        <span className="row-title">Signed copy</span>
        <span className={`text-[15px] ${received ? 'status-ok' : 'status-warn'}`}>
          {received ? 'Received' : 'Not received yet'}
        </span>
      </span>
      {canEdit && (
        <button type="button" onClick={toggle} disabled={busy} className="btn btn-secondary btn-sm">
          {busy ? 'Saving…' : received ? 'Mark not received' : 'Mark received'}
        </button>
      )}
    </div>
  )
}

/** "Delete challan" at the foot of the challan screen (needs challans.delete). */
export function DeleteChallanButton({ challanId, number, backHref }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn btn-danger w-full md:w-auto md:self-start">
        Delete challan
      </button>
      {open && (
        <DeleteChallanModal
          id={challanId}
          number={number}
          onClose={() => setOpen(false)}
          onDeleted={() => { router.push(backHref); router.refresh() }}
        />
      )}
    </>
  )
}
