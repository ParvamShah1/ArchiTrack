'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { setSignedCopyReceived } from '@/app/actions/challans'
import DeleteChallanModal from '../delete-challan-modal'
import { softDangerBtn } from '../styles'
import { ToggleCard } from '../ui'

/** "Signed copy received" switch on the challan screen (needs challans.edit). */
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

  return <ToggleCard title="Signed copy received" checked={received} onChange={toggle} disabled={!canEdit || busy} />
}

/** Opens the delete dialog (needs challans.delete). */
export function DeleteChallanButton({ challanId, number, backHref, label = 'Delete challan', className = 'h-[50px] max-md:h-[44px] w-full' }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${softDangerBtn} text-[17px] max-md:text-[15px] ${className}`}>
        {label}
      </button>
      {open && (
        <DeleteChallanModal
          id={challanId}
          number={number}
          onClose={() => setOpen(false)}
          onDeleted={() => { setOpen(false); router.push(backHref); router.refresh() }}
        />
      )}
    </>
  )
}
