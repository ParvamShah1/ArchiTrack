'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'

// Submits by hand so an error can be shown without clearing what was typed,
// and a second tap can't save twice.
export default function EditCustomerForm({ action, children }) {
  const [error, setError] = useState('')
  const [saving, startSaving] = useTransition()

  function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    const formData = new FormData(e.currentTarget)
    setError('')
    startSaving(async () => {
      const result = await action(formData)
      if (result?.error) setError(result.error)
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {children}

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="flex gap-3 pt-4">
        <button
          type="submit"
          disabled={saving}
          className="flex-1 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Update Customer'}
        </button>
        <Link
          href="/dashboard/customers"
          className="px-6 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors text-center"
        >
          Cancel
        </Link>
      </div>
    </form>
  )
}
