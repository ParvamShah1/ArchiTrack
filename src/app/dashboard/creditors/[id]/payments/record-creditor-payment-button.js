'use client'

import { useState } from 'react'
import { recordCreditorPayment } from '@/app/actions/creditor-payments'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import Modal from '@/components/modal'
import { todayLocal } from '@/lib/utils'

const METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Card', 'Other']

export default function RecordCreditorPaymentButton({ creditorId, creditorName, totalPending }) {
  const [isOpen, setIsOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('')
  const router = useRouter()

  const numericAmount = parseFloat(amount) || 0
  const advanceAmount = numericAmount > totalPending ? numericAmount - Math.max(totalPending, 0) : 0

  const handleSubmit = async (e) => {
    e.preventDefault()
    // The method used to be a required dropdown; the chips need the same check
    if (!method) {
      setError('Choose a payment method')
      return
    }
    setLoading(true)
    setError(null)

    const formData = new FormData(e.target)
    const amt = parseFloat(formData.get('amount'))
    const paymentDate = formData.get('payment_date')
    const paymentMethod = formData.get('payment_method')
    const notes = formData.get('notes')

    const result = await recordCreditorPayment(creditorId, amt, paymentDate, paymentMethod, notes)

    if (result.error) {
      setError(result.error)
      setLoading(false)
    } else {
      e.target.reset()
      setAmount('')
      setMethod('')
      setLoading(false)
      setError(null)
      setIsOpen(false)
      router.refresh()
    }
  }

  const handleClose = () => {
    setIsOpen(false)
    setLoading(false)
    setError(null)
    setAmount('')
    setMethod('')
  }

  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)} className="btn btn-primary w-full md:w-auto">
        Pay
      </button>

      {isOpen && (
        <Modal onClose={handleClose} panelClassName="bg-white dark:bg-neutral-900 text-neutral-950 dark:text-neutral-50 rounded-[22px] max-w-md w-full p-5 md:p-6 max-h-[90dvh] overflow-y-auto">
          <div className="flex justify-between items-center gap-3 mb-4">
            <h2 className="text-xl font-semibold">Pay creditor</h2>
            <button type="button" onClick={handleClose} aria-label="Close" className="btn-icon-plain -mr-2">
              <X size={22} />
            </button>
          </div>

          <div className="list-card mb-4">
            <div className="row !min-h-[52px]">
              <span className="flex-1 muted">Creditor</span>
              <span className="font-semibold text-right break-words">{creditorName}</span>
            </div>
            <div className="row !min-h-[52px]">
              <span className="flex-1 muted">{totalPending < 0 ? 'Advance paid now' : 'Pending now'}</span>
              <span className="row-value">₹{Math.abs(totalPending).toLocaleString('en-IN')}</span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label htmlFor="creditor-pay-amount" className="field-label">Amount</label>
              <input
                id="creditor-pay-amount"
                type="number"
                name="amount"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="field tabular-nums"
              />
              {totalPending > 0 && (
                <button type="button" onClick={() => setAmount(String(totalPending))} className="chip mt-2 tabular-nums">
                  Full amount, ₹{totalPending.toLocaleString('en-IN')}
                </button>
              )}
              {advanceAmount > 0 && (
                <p className="text-[15px] muted mt-2">
                  ₹{advanceAmount.toLocaleString('en-IN')} will be recorded as advance against future purchases.
                </p>
              )}
            </div>

            <div>
              <span id="creditor-pay-method" className="field-label">Payment method</span>
              <div className="chips" role="group" aria-labelledby="creditor-pay-method">
                {METHODS.map(m => (
                  <button key={m} type="button" onClick={() => setMethod(m)} aria-pressed={method === m} className="chip">
                    {m}
                  </button>
                ))}
              </div>
              <input type="hidden" name="payment_method" value={method} />
            </div>

            <div>
              <label htmlFor="creditor-pay-date" className="field-label">Date</label>
              <input id="creditor-pay-date" type="date" name="payment_date" required defaultValue={todayLocal()} className="field" />
            </div>

            <div>
              <label htmlFor="creditor-pay-notes" className="field-label">Notes (optional)</label>
              <textarea
                id="creditor-pay-notes"
                name="notes"
                rows="2"
                className="field resize-none"
                placeholder="Cheque number, transaction id, remarks"
              />
            </div>

            {totalPending > 0 && (
              <div className="flex justify-between gap-3">
                <span className="muted">Left after this</span>
                <span className="font-semibold tabular-nums">₹{Math.max(totalPending - numericAmount, 0).toLocaleString('en-IN')}</span>
              </div>
            )}

            {error && <p className="status-bad" role="alert">{error}</p>}

            <div className="flex flex-col-reverse md:flex-row md:justify-end gap-2.5 pt-1">
              <button type="button" onClick={handleClose} className="btn btn-secondary" disabled={loading}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Saving…' : 'Save payment'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
