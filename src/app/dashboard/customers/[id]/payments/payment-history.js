'use client'

import { useState } from 'react'
import { deletePayment } from '@/app/actions/payments'
import { useRouter } from 'next/navigation'
import { shortDate } from '@/app/dashboard/challans/challan-figures'

/** Deletes a payment after a confirm; `deletingId` is the one being deleted. */
export function useDeletePayment() {
  const [deletingId, setDeletingId] = useState(null)
  const router = useRouter()

  const handleDelete = async (paymentId) => {
    if (!confirm('Are you sure you want to delete this payment? This action cannot be undone.')) {
      return
    }

    setDeletingId(paymentId)
    const result = await deletePayment(paymentId)

    if (result.error) {
      alert(`Error: ${result.error}`)
      setDeletingId(null)
    } else {
      router.refresh()
    }
  }

  return { deletingId, handleDelete }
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
export default function PaymentHistory({ payments, canDelete = true }) {
  const { deletingId, handleDelete } = useDeletePayment()

  if (payments.length === 0) {
    return <p className="muted">No payments in this period.</p>
  }

  const money = (n) => `₹${parseFloat(n).toLocaleString('en-IN')}`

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
                <span className="text-[15px] font-semibold muted">{deletingId === payment.id ? 'Deleting' : 'Tap to delete'}</span>
              )}
            </span>
          </>
        )
        return canDelete ? (
          <button
            key={payment.id}
            type="button"
            onClick={() => handleDelete(payment.id)}
            disabled={deletingId === payment.id}
            className="row w-full text-left"
          >
            {body}
          </button>
        ) : (
          <div key={payment.id} className="row">{body}</div>
        )
      })}
    </div>
  )
}
