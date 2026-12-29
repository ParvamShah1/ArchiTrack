'use client'

import { useEffect, useState } from 'react'
import { recordPayment } from '@/app/actions/payments'
import { saveReceipt } from '@/app/actions/receipts'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import Modal from '@/components/modal'
import SearchableSelect from '@/components/searchable-select'
import { todayLocal, formatDate } from '@/lib/utils'
import { InvoiceMatch, ReceiptDetails, emptyMatch, toAllocations, matchProblem, fillInvoices, rupees } from '@/components/accounting/receipt-fields'

const REF_MODES = [
  { key: 'account', label: 'On Account' },
  { key: 'challan', label: 'Against Challan' },
  { key: 'site', label: 'Against Site' },
]

// `accounting`: { balance, invoices, banks } when this payment can also go in the
// books (lib/receipts), else null. `inAccounting`: opened from the accounting side.
export default function RecordPaymentButton({ customerId, customerName, totalPending, challans = [], sites = [], accounting = null, inAccounting = false, startOpen = false }) {
  const [isOpen, setIsOpen] = useState(startOpen)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [amount, setAmount] = useState('')
  // Payment reference: on account (default) / against challan(s) / against a site
  const [refMode, setRefMode] = useState('account')
  const [refChallanIds, setRefChallanIds] = useState([])
  const [refSiteId, setRefSiteId] = useState('')
  const router = useRouter()

  // "Also include in accounting": starts on or off by itself until it is clicked
  const [method, setMethod] = useState('')
  const [tick, setTick] = useState(null)
  const [match, setMatch] = useState(null)
  const [details, setDetails] = useState({ bank: '', reference: '' })
  const refInvoices = accounting && refMode === 'challan'
    ? accounting.invoices.filter(i => i.challan_ids.some(id => refChallanIds.includes(id)))
    : []
  const toBank = !!method && method !== 'Cash' && method !== 'Other' && !!accounting?.banks.length
  const include = !!accounting && (tick ?? (inAccounting || toBank || refInvoices.length > 0))
  // Not touched yet: a payment for an invoiced challan goes against that invoice
  const currentMatch = match ?? (refInvoices.length > 0
    ? { mode: 'invoice', amounts: fillInvoices(refInvoices, parseFloat(amount) || 0) }
    : emptyMatch)
  // One bank account: that is where the money went
  const bank = details.bank || (accounting?.banks.length === 1 && details.bank !== null ? accounting.banks[0].id : '')

  useEffect(() => {
    // Drop ?record=1 so a reload doesn't open the form again
    if (startOpen) {
      const url = new URL(window.location.href)
      url.searchParams.delete('record')
      window.history.replaceState(null, '', url)
    }
  }, [startOpen])

  const numericAmount = parseFloat(amount) || 0
  const advanceAmount = numericAmount > totalPending ? numericAmount - Math.max(totalPending, 0) : 0

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (refMode === 'challan' && refChallanIds.length === 0) {
      setError('Please select at least one challan this payment is against')
      return
    }
    if (refMode === 'site' && !refSiteId) {
      setError('Please select the site this payment is against')
      return
    }

    const problem = include && matchProblem(currentMatch, accounting.invoices, numericAmount)
    if (problem) {
      setError(problem)
      return
    }

    setLoading(true)
    setError(null)

    const formData = new FormData(e.target)
    const amount = parseFloat(formData.get('amount'))
    const paymentDate = formData.get('payment_date')
    const paymentMethod = formData.get('payment_method')
    const notes = formData.get('notes')

    const reference = {
      challanIds: refMode === 'challan' ? refChallanIds : [],
      siteId: refMode === 'site' ? refSiteId : null,
    }

    let result
    try {
      result = include
        ? await saveReceipt({
            customer_id: customerId,
            payment: { amount, date: paymentDate, method: paymentMethod, notes, challan_ids: reference.challanIds, site_id: reference.siteId },
            bank_account_id: paymentMethod === 'Cash' ? null : bank,
            reference_no: paymentMethod === 'Cash' ? null : details.reference,
            allocations: toAllocations(currentMatch),
          })
        : await recordPayment(customerId, amount, paymentDate, paymentMethod, notes, reference)
    } catch {
      result = { error: 'Could not reach the server. Reload the page to see if the payment was saved before trying again.' }
    }

    if (result.error) {
      setError(result.error)
      setLoading(false)
    } else {
      // Reset form and state
      e.target.reset()
      setAmount('')
      setRefMode('account')
      setRefChallanIds([])
      setRefSiteId('')
      resetAccounting()
      setLoading(false)
      setError(null)
      setIsOpen(false)
      // Refresh the page to show updated data
      router.refresh()
    }
  }

  const resetAccounting = () => {
    setMethod('')
    setTick(null)
    setMatch(null)
    setDetails({ bank: '', reference: '' })
  }

  // Reset state when modal closes
  const handleClose = () => {
    setIsOpen(false)
    setLoading(false)
    setError(null)
    setAmount('')
    setRefMode('account')
    setRefChallanIds([])
    setRefSiteId('')
    resetAccounting()
  }

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="w-full sm:w-auto bg-brand text-brand-contrast px-5 py-2.5 rounded-xl font-medium hover:bg-brand-dark transition-colors"
      >
        Record Payment
      </button>

      {isOpen && (
        <Modal onClose={handleClose} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl max-w-md w-full p-6 max-h-[90dvh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold text-brand">Record Payment</h2>
              <button
                onClick={handleClose}
                className="p-2 -m-2 text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300"
              >
                <X size={24} />
              </button>
            </div>

            <div className="mb-6 p-4 bg-neutral-50 dark:bg-neutral-900 rounded-xl">
              <p className="text-sm text-neutral-600 dark:text-neutral-400">Customer</p>
              <p className="font-semibold text-lg">{customerName}</p>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-2">
                {totalPending < 0 ? 'Current Advance' : 'Current Pending'}{accounting && ' (operations)'}
              </p>
              <p className={`font-bold text-xl ${totalPending < 0 ? 'text-green-600 dark:text-green-400' : 'text-orange-600 dark:text-orange-400'}`}>
                ₹{Math.abs(totalPending).toLocaleString('en-IN')}
              </p>
              {accounting && (
                <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                  Accounting: {rupees(Math.abs(accounting.balance))} {accounting.balance < 0 ? 'advance' : 'due'}
                </p>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                  Payment For *
                </label>
                <div className="grid grid-cols-3 gap-1 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
                  {REF_MODES.map(mode => (
                    <button
                      key={mode.key}
                      type="button"
                      onClick={() => { setRefMode(mode.key); setError(null) }}
                      className={`px-2 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                        refMode === mode.key
                          ? 'bg-brand text-brand-contrast shadow-sm'
                          : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                {refMode === 'challan' && (
                  <div className="mt-2">
                    {challans.length === 0 ? (
                      <p className="text-sm text-neutral-500 dark:text-neutral-400">No challans found for this customer.</p>
                    ) : (
                      <>
                        <SearchableSelect
                          value=""
                          onChange={(v) => {
                            if (v && !refChallanIds.includes(v)) setRefChallanIds(prev => [...prev, v])
                            setError(null)
                          }}
                          placeholder={refChallanIds.length > 0 ? 'Add another challan...' : 'Select challan(s)...'}
                          options={challans
                            .filter(c => !refChallanIds.includes(c.id))
                            .map(c => ({
                              value: c.id,
                              label: `#${c.challan_number} — ${formatDate(c.date)} — ₹${parseFloat(c.total_amount).toLocaleString('en-IN')}`,
                            }))}
                        />
                        {refChallanIds.length > 0 && (
                          <div className="flex flex-wrap gap-2 mt-2">
                            {refChallanIds.map(id => {
                              const c = challans.find(ch => ch.id === id)
                              if (!c) return null
                              return (
                                <span
                                  key={id}
                                  className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 bg-brand/10 text-brand border border-brand/20 rounded-lg text-sm font-medium"
                                >
                                  #{c.challan_number} · ₹{parseFloat(c.total_amount).toLocaleString('en-IN')}
                                  <button
                                    type="button"
                                    onClick={() => setRefChallanIds(prev => prev.filter(x => x !== id))}
                                    className="p-1 hover:bg-brand/20 rounded"
                                    aria-label={`Remove challan ${c.challan_number}`}
                                  >
                                    <X size={14} />
                                  </button>
                                </span>
                              )
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {refMode === 'site' && (
                  <div className="mt-2">
                    {sites.length === 0 ? (
                      <p className="text-sm text-neutral-500 dark:text-neutral-400">No sites found for this customer.</p>
                    ) : (
                      <SearchableSelect
                        value={refSiteId}
                        onChange={(v) => { setRefSiteId(v || ''); setError(null) }}
                        clearable
                        placeholder="Select site..."
                        options={sites.map(s => ({
                          value: s.id,
                          label: `${s.flat_number ? `${s.flat_number}, ` : ''}${s.address}`,
                        }))}
                      />
                    )}
                  </div>
                )}
              </div>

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
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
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

              {accounting && (
                <div className="border border-neutral-200 dark:border-neutral-700 rounded-xl p-4">
                  <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
                    <input type="checkbox" checked={include} onChange={(e) => setTick(e.target.checked)} className="w-5 h-5 shrink-0 accent-brand" />
                    <span className="font-medium">Also include in accounting</span>
                  </label>
                  {include && (
                    <div className="mt-3 space-y-4">
                      <InvoiceMatch match={currentMatch} onChange={setMatch} invoices={accounting.invoices} received={numericAmount} />
                      {method && (
                        <ReceiptDetails
                          value={{ ...details, bank }}
                          onChange={(v) => setDetails({ ...v, bank: v.bank === '' ? null : v.bank })}
                          banks={accounting.banks}
                          method={method}
                        />
                      )}
                    </div>
                  )}
                </div>
              )}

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
        </Modal>
      )}
    </>
  )
}
