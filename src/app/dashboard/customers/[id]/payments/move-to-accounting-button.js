'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Modal from '@/components/modal'
import { saveReceipt } from '@/app/actions/receipts'
import { formatDate } from '@/lib/utils'
import { InvoiceMatch, ReceiptDetails, emptyMatch, toAllocations, matchProblem, rupees } from '@/components/accounting/receipt-fields'

// Moves a payment out of the operations ledger and into accounting
export default function MoveToAccountingButton({ payment, customerId, options }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [match, setMatch] = useState(emptyMatch)
  const [details, setDetails] = useState({ bank: '', reference: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const amount = Number(payment.amount)

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    const problem = matchProblem(match, options.invoices, amount)
    if (problem) return setError(problem)
    setSaving(true)
    setError('')
    try {
      const cash = payment.payment_method === 'Cash'
      const result = await saveReceipt({
        customer_id: customerId,
        payment_id: payment.id,
        bank_account_id: cash ? null : details.bank,
        reference_no: cash ? null : details.reference,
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
                {rupees(amount)} · {payment.payment_method} · {formatDate(payment.payment_date)}
              </p>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">It leaves the operations ledger and becomes a receipt.</p>
            </div>
            <InvoiceMatch match={match} onChange={setMatch} invoices={options.invoices} received={amount} />
            <ReceiptDetails value={details} onChange={setDetails} banks={options.banks} method={payment.payment_method} />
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
