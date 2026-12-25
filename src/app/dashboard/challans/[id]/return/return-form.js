'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createChallanReturn } from '@/app/actions/returns'
import { returnTotals } from '@/lib/returns'

const money = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const qtyText = (n) => (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })
const today = () => new Date().toISOString().split('T')[0]

export default function ReturnForm({ challan, lines, backHref }) {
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
    <form onSubmit={handleSubmit} className="flex flex-col gap-5 max-w-3xl">
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="section-title">How many came back?</h2>
          <button type="button" onClick={returnAll} className="btn btn-secondary btn-sm min-h-[44px]">
            Return everything
          </button>
        </div>

        <div className="list-card">
          {lines.map(line => {
            const value = quantities[line.key] ?? ''
            const tooMany = (Number(value) || 0) > line.returnable + 1e-9
            return (
              <div key={line.key} className="row">
                <div className="flex-1 min-w-0 flex flex-col gap-px">
                  <p className="row-title">{line.description}</p>
                  <p className="row-sub">
                    {qtyText(line.delivered)} delivered
                    {line.returned > 0 && <>, {qtyText(line.returned)} already returned</>}
                    , {money(line.rate)} each
                  </p>
                </div>
                <div className="shrink-0 w-28">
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
                    aria-invalid={tooMany || undefined}
                    className={`field field-sm text-right tabular-nums placeholder:text-sm ${tooMany ? 'border-red-600 dark:border-red-500' : ''}`}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {hasStockLines && (
        <label className="card px-4 py-3 flex items-center gap-3 min-h-[64px] cursor-pointer">
          <span className="flex-1 min-w-0 flex flex-col gap-px">
            <span className="row-title">Add back to stock</span>
            <span className="row-sub">Turn off for damaged sheets that can&apos;t be sold again.</span>
          </span>
          <input
            type="checkbox"
            checked={restock}
            onChange={e => setRestock(e.target.checked)}
            className="w-6 h-6 shrink-0 accent-[var(--color-brand)]"
          />
        </label>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="return_date" className="field-label">Return date</label>
          <input
            id="return_date"
            type="date"
            required
            min={challan.date}
            value={returnDate}
            onChange={e => setReturnDate(e.target.value)}
            className="field"
          />
        </div>
        <div>
          <label htmlFor="reason" className="field-label">Reason (optional)</label>
          <input
            id="reason"
            type="text"
            maxLength={300}
            value={reason}
            onChange={e => setReason(e.target.value)}
            placeholder="e.g. Damaged sheets, extra material"
            className="field"
          />
        </div>
      </div>

      <div className="card p-4">
        <dl className="flex flex-col gap-1.5 tabular-nums">
          <div className="flex justify-between gap-4"><dt className="muted">Items value</dt><dd className="font-semibold">{money(totals.subtotal)}</dd></div>
          {totals.cgst_amount > 0 && <div className="flex justify-between gap-4"><dt className="muted">CGST</dt><dd className="font-semibold">{money(totals.cgst_amount)}</dd></div>}
          {totals.sgst_amount > 0 && <div className="flex justify-between gap-4"><dt className="muted">SGST</dt><dd className="font-semibold">{money(totals.sgst_amount)}</dd></div>}
          {totals.igst_amount > 0 && <div className="flex justify-between gap-4"><dt className="muted">IGST</dt><dd className="font-semibold">{money(totals.igst_amount)}</dd></div>}
          {Number(challan.lumpsum_discount) > 0 && (
            <p className="text-[15px] muted">The challan&apos;s whole-bill discount is applied in the same proportion.</p>
          )}
          <div className="flex justify-between items-baseline gap-4 pt-3 mt-1.5 border-t border-neutral-100 dark:border-neutral-800">
            <dt className="text-[17px] font-semibold">Credit to customer</dt>
            <dd className="text-[22px] font-semibold">{money(totals.total_amount)}</dd>
          </div>
        </dl>
        <p className="mt-2 text-[15px] muted">
          {onLedger
            ? 'This amount is credited on the customer’s ledger and lowers their pending balance. Transport and labour charges are not refunded.'
            : 'This receipt has no saved customer, so no ledger is changed. Settle any refund at the counter.'}
        </p>
      </div>

      {error && (
        <p role="alert" className="status-bad">{error}</p>
      )}

      <div className="action-bar">
        <Link href={backHref} className="btn btn-secondary hidden md:inline-flex">
          Cancel
        </Link>
        <button
          type="submit"
          disabled={saving || chosen.length === 0 || Boolean(overLimit)}
          className="btn btn-primary btn-lg"
        >
          {saving ? 'Saving…' : 'Save return'}
        </button>
      </div>
    </form>
  )
}
