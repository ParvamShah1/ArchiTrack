'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { deleteCompany } from '@/app/actions/companies'

/** Asks, deletes the company, then goes to `backTo` (or refreshes the list it is on). */
export default function DeleteCompanyButton({ company, backTo, className, children, ...props }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function handleDelete() {
    if (!confirm(`Delete "${company.name}"? All its stock items are deleted too.`)) return
    setBusy(true)
    const result = await deleteCompany(company.id)
    setBusy(false)
    if (result.error) return alert('Could not delete the company: ' + result.error)
    if (backTo) router.push(backTo)
    router.refresh()
  }

  return (
    <button type="button" onClick={handleDelete} disabled={busy} className={className} {...props}>
      {children}
    </button>
  )
}
