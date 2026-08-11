'use client'

import { useState } from 'react'
import Link from 'next/link'

/**
 * Client wrapper for the customer add/edit forms.
 *
 * The pages used `<form action={serverAction}>`, which silently discards
 * anything the action returns — so a validation failure looked like "nothing
 * happened". This surfaces the error instead. On success the action redirects.
 */
export default function CustomerForm({ action, children, submitLabel, cancelHref }) {
  const [error, setError] = useState(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setPending(true)
    setError(null)
    try {
      const result = await action(new FormData(e.target))
      // A successful action redirects; only failures return here
      if (result?.error) setError(result.error)
    } catch (err) {
      // NEXT_REDIRECT propagates as a thrown value — not an error to show
      if (err?.digest?.startsWith?.('NEXT_REDIRECT')) throw err
      setError(err?.message || 'Something went wrong. Please try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {children}

      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg">
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        </div>
      )}

      <div className="flex gap-3 pt-4">
        <button
          type="submit"
          disabled={pending}
          className="flex-1 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50"
        >
          {pending ? 'Saving...' : submitLabel}
        </button>
        <Link
          href={cancelHref}
          className="px-6 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors text-center"
        >
          Cancel
        </Link>
      </div>
    </form>
  )
}
