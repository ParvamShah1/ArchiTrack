'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Modal from '@/components/modal'
import { matchReceipt } from '@/app/actions/receipts'
import { matchSupplierPayment } from '@/app/actions/supplier-payments'
import { money } from '@/lib/accounting-ledger'
import { InvoiceMatch, toAllocations, matchProblem } from '@/components/accounting/receipt-fields'

export default function MatchButton({ receipt, openInvoices, supplier = false }) {
  const router = useRouter()
  const amount = Number(receipt.amount)

  // Unpaid invoices, plus the ones this receipt already pays: its own money
  // counts as available again while changing it.
  const byId = new Map(openInvoices.map(i => [i.id, { ...i }]))
  for (const a of receipt.allocations) {
    const open = byId.get(a.invoice_id)
    if (open) open.due = money(open.due + Number(a.amount))
    else byId.set(a.invoice_id, { id: a.invoice_id, number: a.invoice.invoice_number, date: a.invoice.invoice_date, due: Number(a.amount) })
  }
  const invoices = [...byId.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.number.localeCompare(b.number))
  const saved = () => ({
    mode: receipt.allocations.length ? 'invoice' : 'account',
    amounts: Object.fromEntries(receipt.allocations.map(a => [a.invoice_id, String(Number(a.amount))])),
  })

  const [open, setOpen] = useState(false)
  const [match, setMatch] = useState(saved)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    const problem = matchProblem(match, invoices, amount, supplier)
    if (problem) return setError(problem)
    setSaving(true)
    setError('')
    try {
      const result = await (supplier ? matchSupplierPayment : matchReceipt)(receipt.id, toAllocations(match))
      if (result?.error) return setError(result.error)
      setOpen(false)
      router.refresh()
    } catch {
      setError('Could not reach the server. Check the connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <button type="button" onClick={() => { setMatch(saved()); setError(''); setOpen(true) }} className="px-3 py-2.5 text-sm font-medium text-brand hover:underline">
        Change
      </button>
      {open && (
        <Modal onClose={() => !saving && setOpen(false)}>
          <form onSubmit={handleSubmit}>
            <h2 className="text-lg font-semibold mb-4">What is this ₹{amount.toLocaleString('en-IN')} for?</h2>
            <InvoiceMatch match={match} onChange={setMatch} invoices={invoices} received={amount} supplier={supplier} />
            {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400 mt-3">{error}</p>}
            <div className="flex gap-3 mt-5">
              <button type="button" onClick={() => setOpen(false)} disabled={saving}
                className="flex-1 py-3 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium disabled:opacity-50">Close</button>
              <button type="submit" disabled={saving}
                className="flex-1 py-3 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
