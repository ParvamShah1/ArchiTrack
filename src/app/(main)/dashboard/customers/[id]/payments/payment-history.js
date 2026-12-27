'use client'

import { useState } from 'react'
import { deletePayment } from '@/app/actions/payments'
import { useRouter } from 'next/navigation'
import { formatDate } from '@/lib/utils'
import AskDialog from '../../ask-dialog'
import { dueText } from '../../figure'
import { shortDate } from '@/app/(main)/dashboard/challans/challan-figures'

const money = (n) => `₹${parseFloat(n).toLocaleString('en-IN')}`

/** Deletes a payment after asking. Put `dialog` in the page and call `askDelete(payment)`. */
export function useDeletePayment(customerName) {
  const [asking, setAsking] = useState(null) // the payment being asked about
  const [deletingId, setDeletingId] = useState(null)
  const [error, setError] = useState('')
  const router = useRouter()

  const handleDelete = async () => {
    setDeletingId(asking.id)
    setError('')
    const result = await deletePayment(asking.id)

    setDeletingId(null)
    if (result.error) {
      setError(`Error: ${result.error}`)
    } else {
      setAsking(null)
      router.refresh()
    }
  }

  const dialog = asking && (
    <AskDialog
      title={`Delete the ${money(asking.amount)} payment?`}
      text={`Received on ${formatDate(asking.payment_date)} by ${asking.payment_method}. ${customerName} will owe this amount again. This cannot be undone.`}
      confirmLabel="Delete payment"
      busy={!!deletingId}
      error={error}
      onKeep={() => setAsking(null)}
      onConfirm={handleDelete}
    />
  )

  return { deletingId, askDelete: (payment) => { setError(''); setAsking(payment) }, dialog }
}

// "Against challans #12, #15" / "Against site: ..." / null for on-account
export function paymentReference(payment) {
  const refNumbers = (payment.challans_ref || []).map(c => c.challan_number)
  if (refNumbers.length === 0 && payment.challan_id && payment.challan?.challan_number) {
    refNumbers.push(payment.challan.challan_number)
  }
  if (refNumbers.length > 0) {
    return `Against challan${refNumbers.length > 1 ? 's' : ''} ${refNumbers.map(n => `#${n}`).join(', ')}`
  }
  if (payment.challan_id) return 'Against challan'
  if (payment.site_id) {
    const site = payment.site
    const name = site ? `${site.flat_number ? `${site.flat_number}, ` : ''}${site.address}` : ''
    return `Against site${name ? `: ${name}` : ''}`
  }
  return null
}

/** Phone: the payments as rows. A computer shows them in the ledger table. */
export default function PaymentHistory({ payments, customerName, canDelete = true }) {
  const { deletingId, askDelete, dialog } = useDeletePayment(customerName)

  if (payments.length === 0) {
    return <p className="muted">No payments in this period.</p>
  }

  return (
    <div className="list-card">
      {payments.map((payment) => {
        const body = (
          <>
            <span className="flex-1 min-w-0 flex flex-col gap-px">
              <span className="row-title">{payment.payment_method}</span>
              <span className="row-sub break-words">
                {shortDate(payment.payment_date)}, {paymentReference(payment) || 'On account'}
              </span>
              {payment.notes && <span className="row-sub break-words">{payment.notes}</span>}
            </span>
            <span className="shrink-0 flex flex-col items-end text-right">
              <span className="row-value">{money(payment.amount)}</span>
              {canDelete && (
                <span className={`text-[15px] max-md:text-[13px] font-semibold ${dueText}`}>{deletingId === payment.id ? 'Deleting' : 'Delete'}</span>
              )}
            </span>
          </>
        )
        return canDelete ? (
          <button
            key={payment.id}
            type="button"
            onClick={() => askDelete(payment)}
            disabled={deletingId === payment.id}
            className="row w-full text-left"
          >
            {body}
          </button>
        ) : (
          <div key={payment.id} className="row">{body}</div>
        )
      })}
      {dialog}
    </div>
  )
}
