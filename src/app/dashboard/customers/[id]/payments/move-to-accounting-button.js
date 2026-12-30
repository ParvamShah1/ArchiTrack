'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Modal from '@/components/modal'
import { saveReceipt } from '@/app/actions/receipts'
import { saveSupplierPayment } from '@/app/actions/supplier-payments'
import { formatDate } from '@/lib/utils'
import { money } from '@/lib/accounting-ledger'
import { InvoiceMatch, ReceiptDetails, receiptDetails, emptyMatch, toAllocations, matchProblem, rupees } from '@/components/accounting/receipt-fields'

// Moves a payment out of the operations ledger and into accounting.
// supplier: a payment in Creditors, which can also be moved in part.
export default function MoveToAccountingButton({ payment, customerId, options, supplier = false }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [match, setMatch] = useState(emptyMatch)
  const [details, setDetails] = useState({ bank: '', reference: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [part, setPart] = useState(String(Number(payment.amount)))
  const amount = supplier ? Number(part) || 0 : Number(payment.amount)

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    const problem = amount > Number(payment.amount) ? `This payment is only ${rupees(payment.amount)}`
      : matchProblem(match, options.invoices, amount, supplier)
    if (problem) return setError(problem)
    setSaving(true)
    setError('')
    try {
      const result = await (supplier ? saveSupplierPayment : saveReceipt)({
        ...(supplier ? { creditor_id: customerId, amount } : { customer_id: customerId }),
        payment_id: payment.id,
        ...receiptDetails(details, payment.payment_method),
        allocations: toAllocations(match),
      })
      if (result?.error) return setError(result.error)
      setOpen(false)
      router.refresh()
    } catch {
      setError('Could not reach the server. Reload the page to see if it was saved.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="py-1.5 text-xs font-medium text-brand hover:underline">
        Move to accounting
      </button>
      {open && (
        <Modal onClose={() => !saving && setOpen(false)}>
          <form onSubmit={handleSubmit} className="space-y-4 text-left">
            <div>
              <h2 className="text-lg font-semibold">Move to accounting</h2>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                {rupees(payment.amount)} · {payment.payment_method} · {formatDate(payment.payment_date)}
              </p>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">{supplier ? 'It leaves Creditors and becomes a payment voucher.' : 'It leaves the operations ledger and becomes a receipt.'}</p>
            </div>
            {supplier && (
              <div>
                <label htmlFor="move_amount" className="block text-sm font-medium mb-2">Amount to move</label>
                <input id="move_amount" type="number" inputMode="decimal" step="0.01" min="0.01" max={payment.amount} required
                  value={part} onChange={e => setPart(e.target.value)}
                  className="w-full px-4 py-2.5 text-base border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900" />
                {amount > 0 && amount < Number(payment.amount) && (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-2">{rupees(money(Number(payment.amount) - amount))} stays in Creditors.</p>
                )}
              </div>
            )}
            <InvoiceMatch match={match} onChange={setMatch} invoices={options.invoices} received={amount} supplier={supplier} />
            <ReceiptDetails value={details} onChange={setDetails} banks={options.banks} method={payment.payment_method} supplier={supplier} />
            {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
            <div className="flex gap-3">
              <button type="button" onClick={() => setOpen(false)} disabled={saving}
                className="flex-1 py-3 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium disabled:opacity-50">Close</button>
              <button type="submit" disabled={saving}
                className="flex-1 py-3 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium disabled:opacity-50">
                {saving ? 'Moving...' : 'Move'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
