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
    <form onSubmit={handleSubmit}>
      {children}

      {error && <p role="alert" className="status-bad mt-4">{error}</p>}

      <div className="action-bar">
        <Link href="/dashboard/customers" className="btn btn-secondary btn-lg hidden md:inline-flex">Cancel</Link>
        <button type="submit" disabled={saving} className="btn btn-primary btn-lg">{saving ? 'Saving…' : 'Save customer'}</button>
      </div>
    </form>
  )
}
