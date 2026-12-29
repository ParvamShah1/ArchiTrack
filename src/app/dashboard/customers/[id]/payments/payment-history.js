'use client'

import { useState } from 'react'
import { deletePayment } from '@/app/actions/payments'
import { useRouter } from 'next/navigation'
import { formatDate } from '@/lib/utils'
import { Trash2 } from 'lucide-react'
import Link from 'next/link'
import AddToAccountingButton from './add-to-accounting-button'

// `receipts`: { [payment id]: { id, receipt_number } } for payments in accounting.
// `accounting`: what a new receipt needs, or null when this member can't make one.
export default function PaymentHistory({ payments, customerId, canDelete = true, receipts = {}, accounting = null }) {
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
      return `Against Challan${refNumbers.length > 1 ? 's' : ''} ${refNumbers.map(n => `#${n}`).join(', ')}`
    }
    if (payment.challan_id) return 'Against Challan'
    if (payment.site_id) {
      const site = payment.site
      const name = site ? `${site.flat_number ? `${site.flat_number}, ` : ''}${site.address}` : ''
      return `Against Site${name ? `: ${name}` : ''}`
    }
    return null
  }

  function accountingMark(payment) {
    const receipt = receipts[payment.id]
    if (receipt) {
      return (
        <Link href={`/dashboard/accounting/receipts/${receipt.id}`} className="inline-block py-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-brand">
          In accounting: {receipt.receipt_number}
        </Link>
      )
    }
    return accounting && <AddToAccountingButton payment={payment} customerId={customerId} options={accounting} />
  }

  if (payments.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-neutral-600 dark:text-neutral-400">No payments recorded yet</p>
        <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-2">
          Click "Record Payment" to add a payment
        </p>
      </div>
    )
  }

  return (
    <>
    {/* Mobile: stacked cards */}
    <div className="md:hidden divide-y divide-neutral-200 dark:divide-neutral-800">
      {payments.map((payment) => (
        <div key={payment.id} className="py-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold text-green-600 dark:text-green-400">
              ₹{parseFloat(payment.amount).toLocaleString('en-IN')}
              <span className="ml-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">{payment.payment_method}</span>
            </p>
            <p className="text-sm text-neutral-700 dark:text-neutral-300">{formatDate(payment.payment_date)}</p>
            {referenceLabel(payment) && (
              <p className="text-xs font-medium text-brand mt-0.5">{referenceLabel(payment)}</p>
            )}
            {payment.notes && (
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-0.5">{payment.notes}</p>
            )}
            {accountingMark(payment)}
          </div>
          {canDelete && (
          <button
            onClick={() => handleDelete(payment.id)}
            disabled={deletingId === payment.id}
            className="flex-shrink-0 inline-flex items-center justify-center w-11 h-11 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg disabled:opacity-50 transition-colors"
            aria-label="Delete payment"
          >
            <Trash2 size={18} />
          </button>
          )}
        </div>
      ))}
    </div>

    {/* Desktop: table */}
    <div className="hidden md:block overflow-x-auto">
      <table className="w-full">
        <thead className="border-b border-neutral-200 dark:border-neutral-800">
          <tr>
            <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Date</th>
            <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Amount</th>
            <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Method</th>
            <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Reference</th>
            <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Notes</th>
            <th className="text-center py-3 px-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {payments.map((payment) => (
            <tr key={payment.id} className="hover:bg-neutral-50 dark:hover:bg-white/5">
              <td className="py-3 px-4 text-neutral-700 dark:text-neutral-300">
                {formatDate(payment.payment_date)}
              </td>
              <td className="py-3 px-4 font-semibold text-green-600 dark:text-green-400">
                ₹{parseFloat(payment.amount).toLocaleString('en-IN')}
              </td>
              <td className="py-3 px-4 text-neutral-700 dark:text-neutral-300">
                {payment.payment_method}
              </td>
              <td className="py-3 px-4 text-sm">
                {referenceLabel(payment)
                  ? <span className="text-brand font-medium">{referenceLabel(payment)}</span>
                  : <span className="text-neutral-500 dark:text-neutral-400">On Account</span>}
                <div>{accountingMark(payment)}</div>
              </td>
              <td className="py-3 px-4 text-neutral-600 dark:text-neutral-400 text-sm">
                {payment.notes || '—'}
              </td>
              <td className="py-3 px-4 text-center">
                {canDelete && (
                <button
                  onClick={() => handleDelete(payment.id)}
                  disabled={deletingId === payment.id}
                  className="text-red-600 dark:text-red-400 hover:text-red-700 disabled:opacity-50 inline-flex items-center gap-1 text-sm font-medium"
                >
                  <Trash2 size={16} />
                  {deletingId === payment.id ? 'Deleting...' : 'Delete'}
                </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  )
}
