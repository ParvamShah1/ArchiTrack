'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { deleteQuotation } from '@/app/actions/quotations'

// Same delete as the list's bin button, offered on the quotation itself
export default function DeleteQuotationButton({ quotationId, quotationNumber }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function handleDelete() {
    if (!confirm(`Delete quotation #${quotationNumber}? This cannot be undone.`)) return
    setBusy(true)
    const result = await deleteQuotation(quotationId)
    if (result.error) {
      alert('Error: ' + result.error)
      setBusy(false)
    } else {
      router.push('/dashboard/quotations')
      router.refresh()
    }
  }

  return (
    <button type="button" onClick={handleDelete} disabled={busy} className="btn btn-danger w-full md:w-auto">
      {busy ? 'Deleting...' : 'Delete quotation'}
    </button>
  )
}
