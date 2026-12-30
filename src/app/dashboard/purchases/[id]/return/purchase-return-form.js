'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createPurchaseReturn } from '@/app/actions/purchase-returns'
import { purchaseReturnTotals } from '@/lib/purchase-returns'
import { todayLocal } from '@/lib/utils'

const money = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const qty = (n) => (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 })
const CARD = 'bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-6'
const FIELD = 'w-full px-4 py-2.5 text-base border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900'

export default function PurchaseReturnForm({ purchase, lines, earlier, billNumber }) {
  const router = useRouter()
  const [quantities, setQuantities] = useState({})
  const [date, setDate] = useState(() => (todayLocal() < purchase.date ? purchase.date : todayLocal()))
  const [reason, setReason] = useState('')
  const [fromStock, setFromStock] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const chosen = lines
    .map(l => ({ ...l, quantity: Number(quantities[l.key]) || 0 }))
    .filter(l => l.quantity > 0)
    .map(l => ({ ...l, amount: Math.round(l.rate * l.quantity * 100) / 100 }))
  const totals = purchaseReturnTotals(purchase, chosen, earlier)
  const inStock = lines.some(l => l.inventory_id)

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const result = await createPurchaseReturn(purchase.id, {
        lines: chosen.map(l => ({ key: l.key, quantity: l.quantity })), return_date: date, reason, from_stock: fromStock,
      })
      if (!result?.error) return router.push(`/dashboard/purchases/${purchase.id}`)
      setError(result.error)
    } catch {
      setError('Could not reach the server. Check the purchase to see if the return was saved before trying again.')
    }
    setSaving(false)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className={CARD}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Quantity going back</h2>
          <button type="button" className="py-2 text-sm font-medium text-brand hover:underline"
            onClick={() => setQuantities(Object.fromEntries(lines.filter(l => l.returnable > 0).map(l => [l.key, String(l.returnable)])))}>
            Return everything
          </button>
        </div>
        <ul className="mt-2 divide-y divide-neutral-200 dark:divide-neutral-800">
          {lines.map((line, n) => (
            <li key={line.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 py-3">
              <label htmlFor={`line_${n}`} className="min-w-0">
                <span className="block font-medium break-words">{line.description}</span>
                <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                  Bought {qty(line.delivered)} at {money(line.rate)}{line.returned > 0 && ` · ${qty(line.returned)} already returned`}
                </span>
              </label>
              {line.returnable > 0 ? (
                <input id={`line_${n}`} type="number" inputMode="decimal" min="0" max={line.returnable} step={line.inventory_id ? '1' : 'any'} placeholder="0"
                  value={quantities[line.key] ?? ''}
                  onChange={e => { setQuantities(q => ({ ...q, [line.key]: e.target.value })); setError('') }}
                  className="w-full sm:w-32 shrink-0 px-3 py-2.5 text-base text-right border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900" />
              ) : <span className="shrink-0 text-sm text-neutral-600 dark:text-neutral-400">All returned</span>}
            </li>
          ))}
        </ul>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="return_date" className="block text-sm font-medium mb-2">Return date *</label>
          <input id="return_date" type="date" required min={purchase.date} value={date} onChange={e => setDate(e.target.value)} className={FIELD} />
        </div>
        <div>
          <label htmlFor="return_reason" className="block text-sm font-medium mb-2">Reason (optional)</label>
          <input id="return_reason" value={reason} maxLength={300} onChange={e => setReason(e.target.value)} placeholder="e.g. damaged sheets" className={FIELD} />
        </div>
      </div>

      {inStock && (
        <label className="flex items-start gap-3 cursor-pointer">
          <input type="checkbox" checked={fromStock} onChange={e => setFromStock(e.target.checked)} className="mt-0.5 w-5 h-5 shrink-0 accent-brand" />
          <span>
            <span className="font-medium">Take the goods out of stock</span>
            <span className="block text-sm text-neutral-600 dark:text-neutral-400">Untick if you already took them out of inventory.</span>
          </span>
        </label>
      )}

      {chosen.length > 0 && (
        <div className="bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 text-sm">
          <dl className="space-y-2">
            {[
              ['Goods', totals.subtotal],
              totals.cgst_amount > 0 && ['CGST', totals.cgst_amount],
              totals.sgst_amount > 0 && ['SGST', totals.sgst_amount],
            ].filter(Boolean).map(([label, value]) => (
              <div key={label} className="flex justify-between"><dt>{label}</dt><dd className="tabular-nums">{money(value)}</dd></div>
            ))}
            <div className="flex justify-between font-bold text-base pt-2 border-t border-neutral-300 dark:border-neutral-700">
              <dt>Return value</dt><dd className="tabular-nums">{money(totals.total_amount)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-neutral-600 dark:text-neutral-400">
            {billNumber
              ? `This purchase is on GST bill ${billNumber}. What you owe goes down when a debit note is made for this return, in Accounting.`
              : `This lowers what you owe the supplier in Creditors.${Number(purchase.transport_charges) > 0 ? ' Transport is not taken off.' : ''}`}
          </p>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="flex gap-3">
        <button type="button" onClick={() => router.back()} disabled={saving}
          className="flex-1 py-3 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium disabled:opacity-50">Cancel</button>
        <button type="submit" disabled={saving || chosen.length === 0}
          className="flex-1 py-3 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium disabled:opacity-50">
          {saving ? 'Saving...' : 'Save return'}
        </button>
      </div>
    </form>
  )
}
