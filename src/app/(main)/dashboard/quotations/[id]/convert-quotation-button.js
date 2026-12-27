'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { convertQuotation } from '@/app/actions/quotations'

/**
 * Turns the quotation into a challan, or into a walk-in receipt when `walkin`
 * is set. Shows nothing once it is converted (the page says so).
 */
export default function ConvertQuotationButton({ quotationId, alreadyConverted, walkin = false, className = '' }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function handleConvert() {
    setBusy(true)
    const label = walkin ? 'walk-in receipt' : 'challan'
    if (!confirm(`Convert this quotation to a ${label}? Inventory will be deducted for any linked items.`)) {
      setBusy(false)
      return
    }
    const result = await convertQuotation(quotationId, { isWalkin: walkin })
    if (result.error) {
      alert('Error: ' + result.error)
      setBusy(false)
    } else {
      router.push(`/dashboard/challans/${result.challanId}`)
    }
  }

  if (alreadyConverted) return null

  return (
    <button type="button" onClick={handleConvert} disabled={busy} className={className}>
      {busy ? 'Converting...' : walkin ? 'Make walk-in receipt' : <><ArrowRight size={20} className="hidden md:block" />Turn into challan</>}
    </button>
  )
}
