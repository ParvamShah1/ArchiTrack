'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { deletePurchase } from '@/app/actions/purchases'
import { Trash2 } from 'lucide-react'

export default function DeletePurchaseButton({ purchaseId, purchaseNumber, creditorName, date }) {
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
    } else {
      router.refresh()
    }
  }

  return (
    <button
      onClick={handleClick}
      disabled={isDeleting}
      title="Delete purchase"
      className="inline-flex items-center justify-center w-11 h-11 md:w-9 md:h-9 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <Trash2 size={15} />
    </button>
  )
}
