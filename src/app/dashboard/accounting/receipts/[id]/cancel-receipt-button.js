'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Ban } from 'lucide-react'
import Modal from '@/components/modal'
import { cancelReceipt } from '@/app/actions/receipts'

export default function CancelReceiptButton({ id, number, canRemovePayment }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [remove, setRemove] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const result = await cancelReceipt(id, reason, remove)
      if (result?.error) return setError(result.error)
      setOpen(false)
      router.refresh()
    } catch {
      setError('Could not reach the server. Check the connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="flex items-center gap-2 px-5 py-2.5 border border-red-300 dark:border-red-500/40 text-red-600 dark:text-red-400 rounded-xl font-medium hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors">
        <Ban size={18} /> Cancel receipt
      </button>
      {open && (
        <Modal onClose={() => !saving && setOpen(false)}>
          <form onSubmit={handleSubmit}>
            <h2 className="text-lg font-semibold mb-1">Cancel receipt {number}?</h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-4">
              Its invoices become due again. The receipt stays in the list marked Cancelled. This can&apos;t be undone.
            </p>
            <label htmlFor="receipt_reason" className="block text-sm font-medium mb-2">Reason</label>
            <input id="receipt_reason" value={reason} onChange={e => setReason(e.target.value)} required maxLength={200} autoFocus
              placeholder="e.g. cheque bounced"
              className="w-full px-4 py-3 text-base border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900" />
            {canRemovePayment && (
              <label className="flex items-start gap-3 mt-4 py-1 cursor-pointer">
                <input type="checkbox" checked={remove} onChange={e => setRemove(e.target.checked)} className="w-5 h-5 mt-0.5 shrink-0 accent-brand" />
                <span className="text-sm">The money didn&apos;t come. Delete the payment from the operations ledger too.</span>
              </label>
            )}
            {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400 mt-3">{error}</p>}
            <div className="flex gap-3 mt-5">
              <button type="button" onClick={() => setOpen(false)} disabled={saving}
                className="flex-1 py-3 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium disabled:opacity-50">Keep it</button>
              <button type="submit" disabled={saving || !reason.trim()}
                className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-medium disabled:opacity-50">{saving ? 'Cancelling...' : 'Cancel receipt'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
