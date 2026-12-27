'use client'

import { useState } from 'react'
import { recordCreditorPayment } from '@/app/actions/creditor-payments'
import { useRouter } from 'next/navigation'
import { BTN_SOFT, DUE, FactRow, Sheet, rupees } from '@/components/purchases/ui'
import { todayLocal } from '@/lib/utils'

const METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Card', 'Other']

export default function RecordCreditorPaymentButton({ creditorId, creditorName, totalPending, className = 'btn btn-primary' }) {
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
      <button type="button" onClick={() => setIsOpen(true)} className={className}>
        Pay
      </button>

      {isOpen && (
        <Sheet
          title="Pay creditor"
          onClose={handleClose}
          onSubmit={handleSubmit}
          footer={
            <>
              {error && <p className="status-bad" role="alert">{error}</p>}
              <div className="flex items-center gap-4">
                {totalPending > 0 && (
                  <div className="bar-fact md:!flex-col md:!gap-0">
                    <span>Left after this</span>
                    <b>{rupees(Math.max(totalPending - numericAmount, 0))}</b>
                  </div>
                )}
                <button type="submit" className="btn btn-primary btn-lg flex-1 min-w-0 px-3" disabled={loading || numericAmount <= 0}>
                  {loading ? 'Saving…' : 'Save payment'}
                </button>
              </div>
            </>
          }
        >
            <div className="list-card shrink-0">
              <FactRow label="Creditor" value={creditorName} />
              <FactRow label={totalPending < 0 ? 'Advance paid now' : 'Pending now'} value={rupees(Math.abs(totalPending))} className={totalPending > 0 ? DUE : ''} />
            </div>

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
                <button type="button" onClick={() => setAmount(String(totalPending))} className={`${BTN_SOFT} w-full mt-4 tabular-nums`}>
                  Full amount, {rupees(totalPending)}
                </button>
              )}
              {advanceAmount > 0 && (
                <p className="text-[15px] max-md:text-[13px] muted mt-2">
                  {rupees(advanceAmount)} will be recorded as advance against future purchases.
                </p>
              )}
            </div>

            <div>
              <span id="creditor-pay-method" className="section-title block mb-2.5">Payment method</span>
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
                rows="3"
                className="field resize-none"
                placeholder="Cheque number, transaction ID"
              />
            </div>
        </Sheet>
      )}
    </>
  )
}
