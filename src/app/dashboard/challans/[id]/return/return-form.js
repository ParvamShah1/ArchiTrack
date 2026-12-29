'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createChallanReturn } from '@/app/actions/returns'
import { returnTotals } from '@/lib/returns'

const money = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const qtyText = (n) => (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })
const today = () => new Date().toISOString().split('T')[0]

const inputClass = 'w-full px-4 py-2 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 rounded-lg focus:ring-2 focus:ring-brand focus:border-transparent'

export default function ReturnForm({ challan, lines, backHref, invoiceNumber = null }) {
  const router = useRouter()
  const [quantities, setQuantities] = useState({})
  const [returnDate, setReturnDate] = useState(() => (today() < challan.date ? challan.date : today()))
  const [reason, setReason] = useState('')
  const [restock, setRestock] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const hasStockLines = lines.some(l => l.inventory_id && l.returnable > 0)
  const onLedger = Boolean(challan.customer_id)

  const chosen = useMemo(() => lines
    .map(l => ({ ...l, quantity: Number(quantities[l.key]) || 0 }))
    .filter(l => l.quantity > 0)
    .map(l => ({ ...l, amount: Math.round(l.rate * l.quantity * 100) / 100 })), [lines, quantities])

  const totals = useMemo(() => returnTotals(challan, chosen), [challan, chosen])
  const overLimit = chosen.find(l => l.quantity > l.returnable + 1e-9)

  function setQty(key, value) {
    setQuantities(prev => ({ ...prev, [key]: value }))
  }

  function returnAll() {
    setQuantities(Object.fromEntries(lines.filter(l => l.returnable > 0).map(l => [l.key, String(l.returnable)])))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    if (chosen.length === 0) return setError('Enter a quantity for at least one item')
    if (overLimit) return setError(`Only ${qtyText(overLimit.returnable)} of "${overLimit.description}" can be returned`)

    setSaving(true)
    const fd = new FormData()
    fd.set('lines', JSON.stringify(chosen.map(l => ({ key: l.key, quantity: l.quantity }))))
    fd.set('return_date', returnDate)
    fd.set('reason', reason)
    fd.set('restock', restock ? 'true' : 'false')
    const result = await createChallanReturn(challan.id, fd)
    if (result.error) {
      setError(result.error)
      setSaving(false)
      return
    }
    if (result.warning) alert(result.warning)
    router.push(backHref)
    router.refresh()
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-lg font-bold text-brand">Items returned</h2>
          <button type="button" onClick={returnAll} className="text-sm font-medium text-brand hover:underline">
            Return everything
          </button>
        </div>

        <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {lines.map(line => {
            const value = quantities[line.key] ?? ''
            const tooMany = (Number(value) || 0) > line.returnable + 1e-9
            return (
              <div key={line.key} className="py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-neutral-900 dark:text-neutral-100">{line.description}</p>
                  <p className="text-sm text-neutral-500 dark:text-neutral-400">
                    Delivered {qtyText(line.delivered)}
                    {line.returned > 0 && <> • Already returned {qtyText(line.returned)}</>}
                    {' '}• {money(line.rate)} each
                  </p>
                </div>
                <div className="sm:w-40">
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    max={line.returnable}
                    disabled={line.returnable <= 0}
                    value={value}
                    onChange={e => setQty(line.key, e.target.value)}
                    placeholder={line.returnable > 0 ? `Max ${qtyText(line.returnable)}` : 'All returned'}
                    aria-label={`Quantity of ${line.description} returned`}
                    className={`${inputClass} ${tooMany ? 'border-red-500 dark:border-red-500' : ''} disabled:opacity-50`}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="return_date" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">Return date</label>
          <input
            id="return_date"
            type="date"
            required
            min={challan.date}
            value={returnDate}
            onChange={e => setReturnDate(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="reason" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">Reason (optional)</label>
          <input
            id="reason"
            type="text"
            maxLength={300}
            value={reason}
            onChange={e => setReason(e.target.value)}
            placeholder="e.g. Damaged sheets, extra material"
            className={inputClass}
          />
        </div>
        {hasStockLines && (
          <label className="md:col-span-2 flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={restock}
              onChange={e => setRestock(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[var(--color-brand)]"
            />
            <span>
              <span className="font-medium text-neutral-900 dark:text-neutral-100">Add returned items back to stock</span>
              <span className="block text-sm text-neutral-500 dark:text-neutral-400">Untick if the goods are damaged and can&apos;t be sold again.</span>
            </span>
          </label>
        )}
      </div>

      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 sm:p-6">
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-neutral-600 dark:text-neutral-400">Items value</dt><dd>{money(totals.subtotal)}</dd></div>
          {totals.cgst_amount > 0 && <div className="flex justify-between"><dt className="text-neutral-600 dark:text-neutral-400">CGST</dt><dd>{money(totals.cgst_amount)}</dd></div>}
          {totals.sgst_amount > 0 && <div className="flex justify-between"><dt className="text-neutral-600 dark:text-neutral-400">SGST</dt><dd>{money(totals.sgst_amount)}</dd></div>}
          {totals.igst_amount > 0 && <div className="flex justify-between"><dt className="text-neutral-600 dark:text-neutral-400">IGST</dt><dd>{money(totals.igst_amount)}</dd></div>}
          {Number(challan.lumpsum_discount) > 0 && (
            <p className="text-xs text-neutral-500 dark:text-neutral-400">The challan&apos;s whole-bill discount is applied in the same proportion.</p>
          )}
          <div className="flex justify-between pt-2 mt-2 border-t border-neutral-200 dark:border-neutral-800 text-base font-bold">
            <dt>{invoiceNumber ? 'Return value' : 'Credit to customer'}</dt>
            <dd className="text-violet-600 dark:text-violet-400">{money(totals.total_amount)}</dd>
          </div>
        </dl>
        <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
          {invoiceNumber
            ? `Tax invoice ${invoiceNumber} and the customer’s balance stay the same until a credit note is made for this return in Accounting.`
            : onLedger
            ? 'This amount is credited on the customer’s ledger and lowers their pending balance. Transport and labour charges are not refunded.'
            : 'This receipt has no saved customer, so no ledger is changed. Settle any refund at the counter.'}
        </p>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
        <Link href={backHref} className="text-center px-5 py-2.5 rounded-xl font-medium bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 transition-colors">
          Cancel
        </Link>
        <button
          type="submit"
          disabled={saving || chosen.length === 0 || Boolean(overLimit)}
          className="px-5 py-2.5 rounded-xl font-medium bg-brand text-brand-contrast hover:bg-brand-dark disabled:opacity-50 transition-colors"
        >
          {saving ? 'Saving...' : 'Save Return'}
        </button>
      </div>
    </form>
  )
}
