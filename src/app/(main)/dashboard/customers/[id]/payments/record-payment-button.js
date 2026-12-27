'use client'

import { useEffect, useState } from 'react'
import { recordPayment } from '@/app/actions/payments'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import SearchableSelect from '@/components/searchable-select'
import { todayLocal, formatDate } from '@/lib/utils'
import { RupeeIcon } from '@/components/ui/hub'
import { mainBtn } from '../../action-styles'
import { dueText } from '../../figure'
import ScreenDialog from './screen-dialog'

const REF_MODES = [
  { key: 'account', label: 'On account' },
  { key: 'challan', label: 'Against challan' },
  { key: 'site', label: 'Against site' },
]

const METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Card', 'Other']

export default function RecordPaymentButton({ customerId, customerName, totalPending, inPeriod = false, challans = [], sites = [], startOpen = false }) {
  const [isOpen, setIsOpen] = useState(startOpen)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [amount, setAmount] = useState('')
  // Payment reference: on account (default) / against challan(s) / against a site
  const [refMode, setRefMode] = useState('account')
  const [refChallanIds, setRefChallanIds] = useState([])
  const [refSiteId, setRefSiteId] = useState('')
  const [method, setMethod] = useState('')
  const router = useRouter()

  const numericAmount = parseFloat(amount) || 0
  const advanceAmount = numericAmount > totalPending ? numericAmount - Math.max(totalPending, 0) : 0
  const leftAfter = totalPending - numericAmount
  const money = (n) => `₹${Math.abs(n).toLocaleString('en-IN')}`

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
    if (!method) {
      setError('Choose a payment method')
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

    const result = await recordPayment(customerId, amount, paymentDate, paymentMethod, notes, reference)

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
      setMethod('')
      setLoading(false)
      setError(null)
      setIsOpen(false)
      // Refresh the page to show updated data
      router.refresh()
    }
  }

  // Opened from the customer list (?take=1): drop it, so a reload doesn't open this again
  useEffect(() => {
    if (!startOpen) return
    const url = new URL(window.location.href)
    url.searchParams.delete('take')
    window.history.replaceState(null, '', url)
  }, [startOpen])

  // Reset state when modal closes
  const handleClose = () => {
    setIsOpen(false)
    setLoading(false)
    setError(null)
    setAmount('')
    setRefMode('account')
    setRefChallanIds([])
    setRefSiteId('')
    setMethod('')
  }

  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)} className={`${mainBtn} md:order-2`}>
        <RupeeIcon size={18} strokeWidth={2} className="hidden md:block" />
        Take payment
      </button>

      {isOpen && (
        <ScreenDialog title="Take payment" sub={customerName} onClose={handleClose}>
            <div className="list-card mb-4">
              <div className="flex items-center justify-between gap-4 min-h-[48px] max-md:min-h-[44px]">
                <span className="muted">{totalPending < 0 ? 'Advance' : 'Pending'}{inPeriod ? ', this period' : ' now'}</span>
                <span className={`font-semibold tabular-nums ${totalPending > 0 ? dueText : totalPending < 0 ? 'status-ok' : ''}`}>{money(totalPending)}</span>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div>
                <label htmlFor="payment-amount" className="field-label">Amount</label>
                <input
                  id="payment-amount"
                  type="number"
                  name="amount"
                  step="0.01"
                  min="0.01"
                  required
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="field tabular-nums"
                />
                {totalPending > 0 && (
                  <button
                    type="button"
                    onClick={() => setAmount(String(Math.round(totalPending * 100) / 100))}
                    className="btn btn-soft h-[50px] max-md:h-[44px] text-[17px] max-md:text-[15px] w-full mt-4 tabular-nums"
                  >
                    Full amount, {money(totalPending)}
                  </button>
                )}
                {advanceAmount > 0 && (
                  <p className="text-[15px] max-md:text-[13px] status-ok mt-1.5">
                    ₹{advanceAmount.toLocaleString('en-IN')} will be kept as advance and set against future orders.
                  </p>
                )}
              </div>

              <div>
                <p className="section-title mb-2.5" id="payment-method-label">Payment method</p>
                <input type="hidden" name="payment_method" value={method} />
                <div className="chips" role="group" aria-labelledby="payment-method-label">
                  {METHODS.map(m => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => { setMethod(m); setError(null) }}
                      aria-pressed={method === m}
                      className="chip"
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="section-title mb-2.5" id="payment-for-label">Payment for</p>
                <div className="chips" role="group" aria-labelledby="payment-for-label">
                  {REF_MODES.map(mode => (
                    <button
                      key={mode.key}
                      type="button"
                      onClick={() => { setRefMode(mode.key); setError(null) }}
                      aria-pressed={refMode === mode.key}
                      className="chip"
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                {refMode === 'challan' && (
                  <div className="mt-3">
                    {challans.length === 0 ? (
                      <p className="muted">No challans for this customer.</p>
                    ) : (
                      <>
                        <SearchableSelect
                          value=""
                          onChange={(v) => {
                            if (v && !refChallanIds.includes(v)) setRefChallanIds(prev => [...prev, v])
                            setError(null)
                          }}
                          placeholder={refChallanIds.length > 0 ? 'Add another challan' : 'Select challans'}
                          options={challans
                            .filter(c => !refChallanIds.includes(c.id))
                            .map(c => ({
                              value: c.id,
                              label: `#${c.challan_number} — ${formatDate(c.date)} — ₹${parseFloat(c.total_amount).toLocaleString('en-IN')}`,
                            }))}
                        />
                        {refChallanIds.length > 0 && (
                          <div className="flex flex-wrap gap-2 mt-2.5">
                            {refChallanIds.map(id => {
                              const c = challans.find(ch => ch.id === id)
                              if (!c) return null
                              return (
                                <span
                                  key={id}
                                  className="inline-flex items-center gap-1 h-11 pl-4 pr-1 rounded-xl border border-neutral-200 dark:border-neutral-800 font-semibold tabular-nums"
                                >
                                  #{c.challan_number}, ₹{parseFloat(c.total_amount).toLocaleString('en-IN')}
                                  <button
                                    type="button"
                                    onClick={() => setRefChallanIds(prev => prev.filter(x => x !== id))}
                                    className="grid place-items-center w-9 h-9 rounded-lg hover:bg-neutral-100 dark:hover:bg-white/10"
                                    aria-label={`Remove challan ${c.challan_number}`}
                                  >
                                    <X size={16} />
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
                  <div className="mt-3">
                    {sites.length === 0 ? (
                      <p className="muted">No sites for this customer.</p>
                    ) : (
                      <SearchableSelect
                        value={refSiteId}
                        onChange={(v) => { setRefSiteId(v || ''); setError(null) }}
                        clearable
                        placeholder="Select site"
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
                <label htmlFor="payment-date" className="field-label">Date</label>
                <input
                  id="payment-date"
                  type="date"
                  name="payment_date"
                  required
                  defaultValue={todayLocal()}
                  className="field"
                />
              </div>

              <div>
                <label htmlFor="payment-notes" className="field-label">
                  Notes <span className="font-normal">(optional)</span>
                </label>
                <textarea
                  id="payment-notes"
                  name="notes"
                  rows="2"
                  placeholder="Cheque number, transaction ID"
                  className="field resize-none"
                />
              </div>

              {error && <p role="alert" className="status-bad">{error}</p>}

              <div className="action-bar md:mt-0 md:flex-wrap">
                <div className="bar-fact md:w-full">
                  <span>{leftAfter < 0 ? 'Advance after this' : 'Left after this'}</span>
                  <b>{money(leftAfter)}</b>
                </div>
                <button type="button" onClick={handleClose} className="btn btn-secondary hidden md:inline-flex" disabled={loading}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-lg md:h-12 md:text-base md:px-[22px]" disabled={loading}>
                  {loading ? 'Saving' : 'Save payment'}
                </button>
              </div>
            </form>
        </ScreenDialog>
      )}
    </>
  )
}
