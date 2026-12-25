'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { convertQuotation } from '@/app/actions/quotations'

/**
 * "Turn into challan" and, where walk-in receipts are on, "Make walk-in
 * receipt". Renders its buttons side by side so they sit in the page's row of
 * actions; nothing once the quotation is converted (the page shows that).
 */
export default function ConvertQuotationButton({ quotationId, alreadyConverted, walkinEnabled = true }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function handleConvert(asWalkin) {
    setBusy(true)
    const label = asWalkin ? 'walk-in receipt' : 'challan'
    if (!confirm(`Convert this quotation to a ${label}? Inventory will be deducted for any linked items.`)) {
      setBusy(false)
      return
    }
    const result = await convertQuotation(quotationId, { isWalkin: asWalkin })
    if (result.error) {
      alert('Error: ' + result.error)
      setBusy(false)
    } else {
      router.push(`/dashboard/challans/${result.challanId}`)
    }
  }

  if (alreadyConverted) return null

  return (
    <>
      <button type="button" onClick={() => handleConvert(false)} disabled={busy} className="btn btn-primary">
        {busy ? 'Converting...' : 'Turn into challan'}
      </button>
      {walkinEnabled && (
        <button type="button" onClick={() => handleConvert(true)} disabled={busy} className="btn btn-secondary">
          Make walk-in receipt
        </button>
      )}
    </>
  )
}
