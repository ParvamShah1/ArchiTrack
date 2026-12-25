'use client'

import { useState } from 'react'
import { deletePayment } from '@/app/actions/payments'
import { useRouter } from 'next/navigation'
import { formatDate } from '@/lib/utils'
import { Trash2 } from 'lucide-react'

export default function PaymentHistory({ payments, customerId, canDelete = true }) {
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

  // "Against Challans #12, #15" / "Against Site: ..." / null for on-account
  function referenceLabel(payment) {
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

  if (payments.length === 0) {
    return <p className="muted">No payments in this period.</p>
  }

  const money = (n) => `₹${parseFloat(n).toLocaleString('en-IN')}`

  return (
    <>
    {/* Phone: rows */}
    <div className="list-card md:hidden">
      {payments.map((payment) => (
        <div key={payment.id} className="row">
          <div className="flex-1 min-w-0 flex flex-col gap-px">
            <span className="row-title">{payment.payment_method}</span>
            <span className="row-sub break-words">
              {formatDate(payment.payment_date)}, {referenceLabel(payment) || 'On account'}
            </span>
            {payment.notes && <span className="row-sub break-words">{payment.notes}</span>}
          </div>
          <span className="row-value shrink-0">{money(payment.amount)}</span>
          {canDelete && (
          <button
            type="button"
            onClick={() => handleDelete(payment.id)}
            disabled={deletingId === payment.id}
            className="btn-icon-plain -mr-2 text-red-700 dark:text-red-400 disabled:opacity-50"
            aria-label="Delete payment"
          >
            <Trash2 size={20} />
          </button>
          )}
        </div>
      ))}
    </div>

    {/* Computer: table */}
    <div className="card overflow-hidden hidden md:block">
      <div className="overflow-x-auto">
      <table className="tbl">
        <thead>
          <tr>
            <th>Date</th>
            <th>Method</th>
            <th>Paid for</th>
            <th>Notes</th>
            <th className="num">Amount</th>
            {canDelete && <th><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody>
          {payments.map((payment) => (
            <tr key={payment.id}>
              <td className="whitespace-nowrap">{formatDate(payment.payment_date)}</td>
              <td>{payment.payment_method}</td>
              <td className="muted">{referenceLabel(payment) || 'On account'}</td>
              <td className="muted">{payment.notes || '—'}</td>
              <td className="num font-semibold">{money(payment.amount)}</td>
              {canDelete && (
              <td className="num">
                <button
                  type="button"
                  onClick={() => handleDelete(payment.id)}
                  disabled={deletingId === payment.id}
                  className="btn-icon-plain text-red-700 dark:text-red-400 disabled:opacity-50"
                  aria-label="Delete payment"
                >
                  <Trash2 size={20} />
                </button>
              </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
    </>
  )
}
