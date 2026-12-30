'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { setSupplierNote } from '@/app/actions/debit-notes'
import { formatDate } from '@/lib/utils'

const FIELD = 'w-full px-4 py-2.5 text-base border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900'

/** The credit note the supplier sends for the same goods. */
export default function SupplierNoteForm({ id, number, date, min }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [no, setNo] = useState(number || '')
  const [on, setOn] = useState(date || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const result = await setSupplierNote(id, no, on)
      if (result?.error) setError(result.error)
      else {
        setOpen(false)
        router.refresh()
      }
    } catch {
      setError('Could not reach the server. Check the connection and try again.')
    }
    setSaving(false)
  }

  return (
    <div className="mt-4 max-w-xl border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Supplier&apos;s credit note</h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {number ? `${number} of ${formatDate(date)}` : 'Not entered yet. Tally and GST returns need its number.'}
          </p>
        </div>
        {!open && (
          <button type="button" onClick={() => setOpen(true)} className="shrink-0 py-2 text-sm font-medium text-brand hover:underline">
            {number ? 'Change' : 'Add'}
          </button>
        )}
      </div>
      {open && (
        <form onSubmit={handleSubmit} className="mt-3 grid sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="their_no" className="block text-sm font-medium mb-1">Number</label>
            <input id="their_no" required maxLength={40} value={no} onChange={e => setNo(e.target.value)} className={FIELD} />
          </div>
          <div>
            <label htmlFor="their_date" className="block text-sm font-medium mb-1">Date</label>
            <input id="their_date" type="date" required min={min} value={on} onChange={e => setOn(e.target.value)} className={FIELD} />
          </div>
          {error && <p role="alert" className="sm:col-span-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
          <button type="button" onClick={() => setOpen(false)} disabled={saving} className="py-3 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={saving} className="py-3 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
        </form>
      )}
    </div>
  )
}
