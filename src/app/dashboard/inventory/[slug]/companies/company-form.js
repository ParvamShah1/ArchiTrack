'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Add / edit company form. Saves, then opens the companies list as an ordinary
 * page change: a redirect() from the action was sometimes dropped while the
 * list's script loaded, which left the saved form on screen.
 */
export default function CompanyForm({ save, className = '', children }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const fallback = useRef(null)
  useEffect(() => () => clearTimeout(fallback.current), [])

  async function handleSubmit(e) {
    e.preventDefault()
    if (busy) return
    const formData = new FormData(e.currentTarget)
    setBusy(true)
    try {
      const result = await save(formData)
      if (result?.error) {
        alert('Could not save the company: ' + result.error)
      } else {
        const list = `/dashboard/inventory/${formData.get('slug')}/companies`
        router.push(list)
        // Still here after 3 s: the page change was dropped, so load the list in full
        fallback.current = setTimeout(() => window.location.assign(list), 3000)
        return
      }
    } catch {
      alert('Could not save the company. Check your connection and try again.')
    }
    setBusy(false)
  }

  return (
    <form onSubmit={handleSubmit} aria-busy={busy} className={className}>
      <fieldset disabled={busy} className="contents">{children}</fieldset>
    </form>
  )
}
