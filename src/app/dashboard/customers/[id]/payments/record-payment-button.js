'use client'

import { useState } from 'react'
import { recordPayment } from '@/app/actions/payments'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import { useEscapeKey } from '@/lib/hooks/use-escape-key'
import { todayLocal } from '@/lib/utils'

export default function RecordPaymentButton({ customerId, customerName, totalPending }) {
  const [isOpen, setIsOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [amount, setAmount] = useState('')
  const router = useRouter()

  const numericAmount = parseFloat(amount) || 0
  const advanceAmount = numericAmount > totalPending ? numericAmount - Math.max(totalPending, 0) : 0

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const formData = new FormData(e.target)
    const amount = parseFloat(formData.get('amount'))
    const paymentDate = formData.get('payment_date')
    const paymentMethod = formData.get('payment_method')
    const notes = formData.get('notes')

    const result = await recordPayment(customerId, amount, paymentDate, paymentMethod, notes)

    if (result.error) {
      setError(result.error)
      setLoading(false)
    } else {
      // Reset form and state
      e.target.reset()
      setAmount('')
      setLoading(false)
      setError(null)
      setIsOpen(false)
      // Refresh the page to show updated data
      router.refresh()
    }
  }

  // Reset state when modal closes
  const handleClose = () => {
    setIsOpen(false)
    setLoading(false)
    setError(null)
    setAmount('')
  }

  useEscapeKey(handleClose, isOpen)

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="bg-brand text-brand-contrast px-5 py-2.5 rounded-xl font-medium hover:bg-brand-dark transition-colors"
      >
        Record Payment
      </button>

      {isOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-neutral-900 rounded-2xl max-w-md w-full p-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold text-brand">Record Payment</h2>
              <button
                onClick={handleClose}
                className="text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300"
              >
                <X size={24} />
              </button>
            </div>

            <div className="mb-6 p-4 bg-neutral-50 dark:bg-neutral-900 rounded-xl">
              <p className="text-sm text-neutral-600 dark:text-neutral-400">Customer</p>
              <p className="font-semibold text-lg">{customerName}</p>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-2">
                {totalPending < 0 ? 'Current Advance' : 'Current Pending'}
              </p>
              <p className={`font-bold text-xl ${totalPending < 0 ? 'text-green-600 dark:text-green-400' : 'text-orange-600 dark:text-orange-400'}`}>
                ₹{Math.abs(totalPending).toLocaleString('en-IN')}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                  Amount *
                </label>
                <input
                  type="number"
                  name="amount"
                  step="0.01"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-4 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:ring-2 focus:ring-brand focus:border-transparent"
                  placeholder="Enter amount"
                />
                {advanceAmount > 0 && (
                  <p className="text-xs text-green-600 dark:text-green-400 mt-1.5">
                    ₹{advanceAmount.toLocaleString('en-IN')} will be recorded as advance and adjusted against future orders.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                  Payment Date *
                </label>
                <input
                  type="date"
                  name="payment_date"
                  required
                  defaultValue={todayLocal()}
                  className="w-full px-4 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:ring-2 focus:ring-brand focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                  Payment Method *
                </label>
                <select
                  name="payment_method"
                  required
                  className="w-full px-4 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:ring-2 focus:ring-brand focus:border-transparent"
                >
                  <option value="">Select method</option>
                  <option value="Cash">Cash</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="UPI">UPI</option>
                  <option value="Card">Card</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                  Notes (Optional)
                </label>
                <textarea
                  name="notes"
                  rows="3"
                  className="w-full px-4 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:ring-2 focus:ring-brand focus:border-transparent resize-none"
                  placeholder="Add any notes..."
                />
              </div>

              {error && (
                <div className="p-3 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg">
                  <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
                </div>
              )}

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={handleClose}
                  className="flex-1 px-4 py-2.5 border border-neutral-300 dark:border-neutral-700 rounded-lg font-medium hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
                  disabled={loading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2.5 bg-brand text-brand-contrast rounded-lg font-medium hover:bg-brand-dark transition-colors disabled:opacity-50"
                  disabled={loading}
                >
                  {loading ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
