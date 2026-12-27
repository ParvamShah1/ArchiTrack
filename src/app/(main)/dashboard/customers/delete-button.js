'use client'

import { deleteCustomer } from '@/app/actions/customers'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import AskDialog from './ask-dialog'
import { textBtn } from './action-styles'
import { dueText } from './figure'

/**
 * Deletes a customer after asking.
 *   variant "icon" — a round bin button for list rows
 *   variant "text" — "Delete" with a bin, in the computer's table
 *   variant "full" — "Delete customer", the last button on the customer's screen
 *   redirectTo     — where to go once it is gone (the screen it was on no longer exists)
 */
export default function DeleteCustomerButton({ id, name, variant = 'icon', redirectTo = null }) {
  const [asking, setAsking] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()

  async function handleDelete() {
    setIsDeleting(true)
    setError('')
    const result = await deleteCustomer(id)

    if (result.error) {
      setError('Error deleting customer: ' + result.error)
      setIsDeleting(false)
    } else if (redirectTo) {
      router.push(redirectTo)
    } else {
      setAsking(false)
      setIsDeleting(false)
    }
  }

  const ask = () => { setError(''); setAsking(true) }

  return (
    <>
      {variant === 'full' ? (
        <button type="button" onClick={ask} className="btn btn-danger h-[50px] max-md:h-[44px] text-[17px] max-md:text-[15px] w-full md:w-auto md:self-start">
          Delete customer
        </button>
      ) : variant === 'text' ? (
        <button type="button" onClick={ask} aria-label={`Delete ${name}`} className={`${textBtn} ${dueText}`}>
          <Trash2 size={17} />
          Delete
        </button>
      ) : (
        <button type="button" onClick={ask} aria-label={`Delete ${name}`} className={`btn-icon-plain ${dueText}`}>
          <Trash2 size={20} />
        </button>
      )}
      {asking && (
        <AskDialog
          title={`Delete ${name}?`}
          text="This cannot be undone."
          confirmLabel="Delete customer"
          busy={isDeleting}
          error={error}
          onKeep={() => setAsking(false)}
          onConfirm={handleDelete}
        />
      )}
    </>
  )
}
