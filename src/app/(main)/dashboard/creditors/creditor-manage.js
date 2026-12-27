'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createCreditor, updateCreditor, deleteCreditor } from '@/app/actions/creditors'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'
import { BTN_CELL, BTN_DANGER_SOFT, Sheet } from '@/components/purchases/ui'

/** New creditor, or edit one when `creditor` is given. */
export function CreditorForm({ creditor = null, onClose }) {
  const router = useRouter()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [name, setName] = useState(creditor?.name || '')
  const handleEnterNav = useEnterNavigation()

  async function handleSubmit(e) {
    e.preventDefault()
    setIsSubmitting(true)
    const formData = new FormData(e.target)
    const result = creditor ? await updateCreditor(creditor.id, formData) : await createCreditor(formData)
    setIsSubmitting(false)
    if (result.error) return alert('Error: ' + result.error)
    onClose()
    router.refresh()
  }

  return (
    <Sheet
      title={creditor ? 'Edit creditor' : 'New creditor'}
      onClose={onClose}
      onSubmit={handleSubmit}
      onKeyDown={handleEnterNav}
      footer={
        <button type="submit" disabled={isSubmitting || !name.trim()} className="btn btn-primary btn-lg">
          {isSubmitting ? 'Saving…' : 'Save creditor'}
        </button>
      }
    >
      <div>
        <label htmlFor="creditor-name" className="field-label">Creditor name</label>
        <input type="text" id="creditor-name" name="name" required value={name} onChange={(e) => setName(e.target.value)} className="field" />
      </div>
      <div>
        <label htmlFor="creditor-phone" className="field-label">Phone number (optional)</label>
        <input type="tel" id="creditor-phone" name="phone" defaultValue={creditor?.phone || ''} className="field" />
      </div>
      <div>
        <label htmlFor="creditor-gstin" className="field-label">GSTIN (optional)</label>
        <input type="text" id="creditor-gstin" name="gstin" defaultValue={creditor?.gstin || ''} className="field uppercase" maxLength={15} />
      </div>
    </Sheet>
  )
}

/** Asks first, then deletes. Resolves true once the creditor is gone. */
export async function confirmDeleteCreditor(c) {
  if (!confirm(`Delete creditor "${c.name}"? This also deletes their product price list and any panels tied to them.`)) return false
  const result = await deleteCreditor(c.id)
  if (result.error) {
    alert('Error: ' + result.error)
    return false
  }
  return true
}

export function EditCreditorButton({ creditor }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={BTN_CELL}>Edit</button>
      {open && <CreditorForm creditor={creditor} onClose={() => setOpen(false)} />}
    </>
  )
}

export function DeleteCreditorButton({ creditor }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function remove() {
    setBusy(true)
    const gone = await confirmDeleteCreditor(creditor)
    setBusy(false)
    if (!gone) return
    router.push('/dashboard/creditors')
    router.refresh()
  }

  return (
    <button type="button" onClick={remove} disabled={busy} className={`${BTN_DANGER_SOFT} w-full md:w-auto md:self-start`}>
      {busy ? 'Deleting…' : 'Delete creditor'}
    </button>
  )
}
