'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import Modal from '@/components/modal'
import { saveReceipt } from '@/app/actions/receipts'
import { saveSupplierPayment } from '@/app/actions/supplier-payments'
import { siteName } from '@/lib/site-ledger'
import { todayLocal } from '@/lib/utils'
import { InvoiceMatch, ReceiptDetails, receiptDetails, emptyMatch, toAllocations, matchProblem, rupees } from '@/components/accounting/receipt-fields'

const FIELD = 'w-full px-4 py-2.5 text-base border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900'
const METHODS = ['Cash', 'Cheque', 'Bank Transfer', 'UPI', 'Card', 'Other']

// Record Payment on the accounting side: saved as a receipt, not in operations.
// options: { balance, invoices, banks } from getReceiptOptions
// supplier: money paid to a supplier instead, with options from getSupplierPaymentOptions
export default function RecordReceiptButton({ customerId, customerName, options, sites = [], startOpen = false, supplier = false }) {
  const router = useRouter()
  const blank = () => ({
    amount: '', date: todayLocal(), method: '', notes: '', site: '',
    bank: options.banks.length === 1 ? options.banks[0].id : '', reference: '', instrumentDate: '', partyBank: '',
  })
  const [open, setOpen] = useState(startOpen)
  const [form, setForm] = useState(blank)
  const [match, setMatch] = useState(emptyMatch)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }))
  const amount = parseFloat(form.amount) || 0

  useEffect(() => {
    // Drop ?record=1 so a reload doesn't open the form again
    if (startOpen) {
      const url = new URL(window.location.href)
      url.searchParams.delete('record')
      window.history.replaceState(null, '', url)
    }
  }, [startOpen])

  function close() {
    if (saving) return
    setOpen(false)
    setForm(blank())
    setMatch(emptyMatch)
    setError('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    const problem = matchProblem(match, options.invoices, amount, supplier)
    if (problem) return setError(problem)
    setSaving(true)
    setError('')
    try {
      const result = await (supplier ? saveSupplierPayment : saveReceipt)({
        [supplier ? 'creditor_id' : 'customer_id']: customerId,
        payment: { amount, date: form.date, method: form.method, notes: form.notes, site_id: form.site || null },
        ...receiptDetails(form, form.method),
        allocations: toAllocations(match),
      })
      if (result?.error) return setError(result.error)
      setOpen(false)
      setForm(blank())
      setMatch(emptyMatch)
      router.refresh()
    } catch {
      setError('Could not reach the server. Reload the page to see if it was saved before trying again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="w-full sm:w-auto bg-brand text-brand-contrast px-5 py-2.5 rounded-xl font-medium hover:bg-brand-dark transition-colors">
        Record Payment
      </button>

      {open && (
        <Modal onClose={close} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl max-w-md w-full p-6 max-h-[90dvh] overflow-y-auto">
          <div className="flex justify-between items-start gap-3 mb-4">
            <div>
              <h2 className="text-2xl font-bold text-brand">{supplier ? 'Pay supplier' : 'Accounting payment'}</h2>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                {customerName} · {rupees(Math.abs(options.balance))} {options.balance < 0 ? (supplier ? 'advance paid' : 'advance') : (supplier ? 'to pay' : 'due')}
              </p>
            </div>
            <button type="button" onClick={close} aria-label="Close" className="p-2 -m-2 text-neutral-500 dark:text-neutral-400"><X size={24} /></button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="receipt_amount" className="block text-sm font-medium mb-2">Amount *</label>
              <input id="receipt_amount" type="number" inputMode="decimal" step="0.01" min="0.01" required autoFocus
                value={form.amount} onChange={set('amount')} className={FIELD} />
            </div>
            <InvoiceMatch match={match} onChange={setMatch} invoices={options.invoices} received={amount} supplier={supplier} />
            <div>
              <label htmlFor="receipt_date" className="block text-sm font-medium mb-2">Payment date *</label>
              <input id="receipt_date" type="date" required value={form.date} onChange={set('date')} className={FIELD} />
            </div>
            <div>
              <label htmlFor="receipt_method" className="block text-sm font-medium mb-2">Payment method *</label>
              <select id="receipt_method" required value={form.method} onChange={set('method')} className={FIELD}>
                <option value="">Select method</option>
                {METHODS.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            {form.method && (
              <ReceiptDetails value={form} onChange={v => setForm(f => ({ ...f, ...v }))} banks={options.banks} method={form.method} supplier={supplier} />
            )}
            {sites.length > 0 && (
              <div>
                <label htmlFor="receipt_site" className="block text-sm font-medium mb-2">Site (optional)</label>
                <select id="receipt_site" value={form.site} onChange={set('site')} className={FIELD}>
                  <option value="">{match.mode === 'invoice' ? 'Same as the invoice' : 'No site'}</option>
                  {sites.map(s => <option key={s.id} value={s.id}>{siteName(s)}</option>)}
                </select>
              </div>
            )}
            <div>
              <label htmlFor="receipt_notes" className="block text-sm font-medium mb-2">Notes (optional)</label>
              <textarea id="receipt_notes" rows={2} value={form.notes} onChange={set('notes')} className={`${FIELD} resize-none`} />
            </div>
            {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={close} disabled={saving}
                className="flex-1 py-3 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium disabled:opacity-50">Cancel</button>
              <button type="submit" disabled={saving}
                className="flex-1 py-3 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium disabled:opacity-50">
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
