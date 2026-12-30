'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Ban } from 'lucide-react'
import Modal from '@/components/modal'
import { cancelPurchaseBill } from '@/app/actions/purchase-bills'

export default function CancelBillButton({ id, number, hasPurchases, hasPayments }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const result = await cancelPurchaseBill(id, reason)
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
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 px-5 py-2.5 border border-red-300 dark:border-red-500/40 text-red-600 dark:text-red-400 rounded-xl font-medium hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
      >
        <Ban size={18} /> Cancel bill
      </button>

      {open && (
        <Modal onClose={() => !saving && setOpen(false)}>
          <form onSubmit={handleSubmit}>
            <h2 className="text-lg font-semibold mb-1">Cancel bill {number}?</h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-4">
              It stays in the list marked Cancelled, and its number is not used again.{hasPurchases && ' Its purchases count in the Creditors balance again.'}{hasPayments && ' What is paid on it stays in accounting, on account.'} This can&apos;t be undone.
            </p>
            <label htmlFor="cancel_reason" className="block text-sm font-medium mb-2">Reason</label>
            <input
              id="cancel_reason"
              value={reason}
              onChange={e => setReason(e.target.value)}
              required
              maxLength={200}
              autoFocus
              placeholder="e.g. wrong supplier"
              className="w-full px-4 py-3 text-base border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900"
            />
            {error && <p className="text-sm text-red-600 dark:text-red-400 mt-3">{error}</p>}
            <div className="flex gap-3 mt-5">
              <button type="button" onClick={() => setOpen(false)} disabled={saving}
                className="flex-1 py-3 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium disabled:opacity-50">
                Keep it
              </button>
              <button type="submit" disabled={saving || !reason.trim()}
                className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-medium disabled:opacity-50">
                {saving ? 'Cancelling...' : 'Cancel bill'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
