'use client'

import { useState } from 'react'
import { deleteCreditorPayment } from '@/app/actions/creditor-payments'
import { useRouter } from 'next/navigation'
import { formatDate } from '@/lib/utils'
import { Trash2 } from 'lucide-react'

export default function CreditorPaymentHistory({ payments, creditorId, canDelete = true }) {
  const [deletingId, setDeletingId] = useState(null)
  const router = useRouter()

  const handleDelete = async (paymentId) => {
    if (!confirm('Delete this payment? This cannot be undone.')) return

    setDeletingId(paymentId)
    const result = await deleteCreditorPayment(paymentId)

    if (result.error) {
      alert(`Error: ${result.error}`)
      setDeletingId(null)
    } else {
      router.refresh()
    }
  }

  if (payments.length === 0) {
    return <p className="muted">No payments recorded yet.</p>
  }

  const rupees = (n) => `₹${parseFloat(n).toLocaleString('en-IN')}`

  return (
    <>
      {/* Phone: rows */}
      <div className="list-card md:hidden">
        {payments.map((payment) => (
          <div key={payment.id} className="row !gap-1">
            <div className="flex-1 min-w-0 flex flex-col gap-px">
              <span className="row-title">{payment.payment_method}</span>
              <span className="row-sub">{formatDate(payment.payment_date)}</span>
              {payment.notes && <span className="row-sub break-words">{payment.notes}</span>}
            </div>
            <span className="row-value shrink-0">{rupees(payment.amount)}</span>
            {canDelete && (
              <button
                type="button"
                onClick={() => handleDelete(payment.id)}
                disabled={deletingId === payment.id}
                className="btn-icon-plain -mr-2 text-red-700 dark:text-red-400"
                aria-label="Delete payment"
              >
                <Trash2 size={18} />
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
                <th>Notes</th>
                <th className="num">Amount</th>
                {canDelete && <th className="num">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {payments.map((payment) => (
                <tr key={payment.id}>
                  <td className="whitespace-nowrap">{formatDate(payment.payment_date)}</td>
                  <td>{payment.payment_method}</td>
                  <td className="muted">{payment.notes || '—'}</td>
                  <td className="num font-semibold">{rupees(payment.amount)}</td>
                  {canDelete && (
                    <td className="num">
                      <button
                        type="button"
                        onClick={() => handleDelete(payment.id)}
                        disabled={deletingId === payment.id}
                        className="btn btn-ghost btn-sm text-red-700 dark:text-red-400"
                      >
                        <Trash2 size={16} />
                        {deletingId === payment.id ? 'Deleting…' : 'Delete'}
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
