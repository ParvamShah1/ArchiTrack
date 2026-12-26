'use client'

import { deleteCustomer } from '@/app/actions/customers'
import { softDangerBtn } from '@/app/dashboard/challans/styles'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Deletes a customer after a confirm.
 *   variant "icon" — a round bin button for list rows
 *   variant "full" — "Delete customer", the last button on the customer's screen
 *   redirectTo     — where to go once it is gone (the screen it was on no longer exists)
 */
export default function DeleteCustomerButton({ id, name, variant = 'icon', redirectTo = null }) {
  const [isDeleting, setIsDeleting] = useState(false)
  const router = useRouter()

  async function handleDelete() {
    if (!confirm(`Are you sure you want to delete "${name}"?`)) {
      return
    }

    setIsDeleting(true)
    const result = await deleteCustomer(id)

    if (result.error) {
      alert('Error deleting customer: ' + result.error)
      setIsDeleting(false)
    } else if (redirectTo) {
      router.push(redirectTo)
    }
  }

  if (variant === 'full') {
    return (
      <button type="button" onClick={handleDelete} disabled={isDeleting} className={`${softDangerBtn} h-[50px] text-[17px] w-full`}>
        {isDeleting ? 'Deleting' : 'Delete customer'}
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={isDeleting}
      aria-label={`Delete ${name}`}
      className="btn-icon-plain text-red-700 dark:text-red-400 disabled:opacity-50"
    >
      <Trash2 size={20} />
    </button>
  )
}
