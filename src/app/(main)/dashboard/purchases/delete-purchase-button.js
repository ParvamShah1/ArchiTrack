'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { deletePurchase } from '@/app/actions/purchases'
import { Trash2 } from 'lucide-react'
import { BTN_DANGER_SOFT } from '@/components/purchases/ui'

/**
 * Deletes a purchase bill after a confirm. In a list it is a round icon
 * button; with `label` it is a full red button (the bill's own screen), and
 * `redirectTo` is where to go once the bill is gone.
 */
export default function DeletePurchaseButton({ purchaseId, purchaseNumber, creditorName, date, label, redirectTo, wide = false }) {
  const router = useRouter()
  const [isDeleting, setIsDeleting] = useState(false)

  async function handleClick() {
    const num = purchaseNumber ? `#${purchaseNumber}` : ''
    const ctx = creditorName ? `${creditorName} (${date})` : 'this purchase'
    if (!confirm(`Delete purchase ${num} from ${ctx}? This cannot be undone. If this bill added items to stock, they are taken back out of stock.`)) return

    setIsDeleting(true)
    const result = await deletePurchase(purchaseId)
    if (result.error) {
      alert('Error: ' + result.error)
      setIsDeleting(false)
    } else if (redirectTo) {
      router.push(redirectTo)
      router.refresh()
    } else {
      router.refresh()
    }
  }

  if (label) {
    return (
      <button type="button" onClick={handleClick} disabled={isDeleting} className={`${BTN_DANGER_SOFT} w-full print:hidden ${wide ? '' : 'md:w-auto'}`}>
        {isDeleting ? 'Deleting…' : label}
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isDeleting}
      title="Delete purchase"
      aria-label={`Delete purchase ${purchaseNumber || ''}`.trim()}
      className="btn-icon-plain text-red-700 dark:text-red-400"
    >
      <Trash2 size={18} />
    </button>
  )
}
