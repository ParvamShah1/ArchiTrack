'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createCreditNote } from '@/app/actions/credit-notes'
import { createDebitNote } from '@/app/actions/debit-notes'
import { DEBIT_REASONS } from '@/lib/debit-note'
import { buildCreditNote, gstCreditDeadline, CREDIT_REASONS } from '@/lib/credit-note'
import { formatDate, todayLocal } from '@/lib/utils'

const FIELD = 'w-full px-4 py-2.5 text-base border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900'
const CARD = 'bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-6'
const rupees = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// Quantities of the picked returns, as text for the boxes
function fromReturns(lines, returns, picked) {
  const values = {}
  for (const line of lines) {
    const sum = returns.filter(r => picked.includes(r.id)).reduce((s, r) => s + (r.quantities[line.id] || 0), 0)
    if (sum > 0) values[line.id] = String(Math.min(Math.round(sum * 1000) / 1000, line.left_quantity))
  }
  return values
}

/**
 * invoice, lines, leftTotal and returns come from getCreditNoteForm.
 * supplier: a debit note on a supplier's GST bill instead, from getDebitNoteForm.
 */
export default function CreditNoteForm({ invoice, lines, leftTotal, returns, startReturn, supplier = false }) {
  const note = supplier ? 'debit note' : 'credit note'
  const reasons = supplier ? DEBIT_REASONS : CREDIT_REASONS
  const router = useRouter()
  const start = startReturn && returns.some(r => r.id === startReturn) ? [startReturn] : returns.map(r => r.id)
  const [kind, setKind] = useState('return')
  const [picked, setPicked] = useState(start)
  const [quantities, setQuantities] = useState(() => fromReturns(lines, returns, start))
  const [amounts, setAmounts] = useState({})
  const [date, setDate] = useState(() => (todayLocal() < invoice.date ? invoice.date : todayLocal()))
  const [notes, setNotes] = useState('')
  const [reason, setReason] = useState('02')
  const [buyerNote, setBuyerNote] = useState('') // the other side's own note
  const [theirDate, setTheirDate] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const returned = kind === 'return'
  const values = returned ? quantities : amounts
  const setValues = returned ? setQuantities : setAmounts
  const built = buildCreditNote({ lines, kind, values, igst: invoice.igst, leftTotal })
  const totals = built.totals
  const missing = returned ? returns.filter(r => picked.includes(r.id)).flatMap(r => r.missing) : []
  const deadline = gstCreditDeadline(invoice.date)

  function toggleReturn(id) {
    const next = picked.includes(id) ? picked.filter(x => x !== id) : [...picked, id]
    setPicked(next)
    setQuantities(fromReturns(lines, returns, next))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    if (built.error) return setError(built.error)
    setSaving(true)
    setError('')
    try {
      const result = await (supplier ? createDebitNote : createCreditNote)({
        invoice_id: invoice.id, kind, reason_code: reason, note_date: date, values, notes,
        ...(supplier ? { supplier_note_no: buyerNote, supplier_note_date: theirDate } : { buyer_debit_note_no: buyerNote }),
        return_ids: returned ? picked : [],
      })
      if (result?.error) return setError(result.error)
      router.push(`/dashboard/accounting/${supplier ? 'debit' : 'credit'}-notes/${result.id}`)
    } catch {
      setError(`Could not reach the server. Check the ${supplier ? 'Debit' : 'Credit'} Notes list to see if it was saved before trying again.`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid grid-cols-2 gap-1 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
        {[['return', 'Goods returned'], ['rate', 'Rate or discount']].map(([key, label]) => (
          <button key={key} type="button" aria-pressed={kind === key} onClick={() => { setKind(key); setError('') }}
            className={`px-2 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              kind === key ? 'bg-brand text-brand-contrast shadow-sm' : 'text-neutral-600 dark:text-neutral-400'
            }`}>
            {label}
          </button>
        ))}
      </div>

      {returned && returns.length > 0 && (
        <div className={CARD}>
          <h2 className="font-semibold mb-1">Returns waiting for a {note}</h2>
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {returns.map(r => (
              <li key={r.id}>
                <label className="flex items-start gap-3 py-3 cursor-pointer">
                  <input type="checkbox" checked={picked.includes(r.id)} onChange={() => toggleReturn(r.id)} className="mt-0.5 w-5 h-5 shrink-0 accent-brand" />
                  <span className="min-w-0 text-sm">
                    <span className="block font-medium">{r.number} · {formatDate(r.date)}{!supplier && ` · Challan #${r.challan_number}`}</span>
                    <span className="block text-neutral-600 dark:text-neutral-400 break-words">{r.goods.join(', ')}{r.reason && `. ${r.reason}`}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
      {missing.length > 0 && (
        <p className="p-4 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-sm text-amber-800 dark:text-amber-300">
          Not matched to {supplier ? 'a bill' : 'an invoice'} line: {missing.join(', ')}. Enter the quantity on the right line below.
        </p>
      )}

      <div className={CARD}>
        <h2 className="font-semibold">{returned ? 'Quantity returned' : 'Amount to reduce, before GST'}</h2>
        {returned && returns.length === 0 && (
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            This doesn&apos;t change stock. {supplier
              ? 'To take the goods out of stock, press Return goods on the purchase first.'
              : 'To put goods back in stock, record the return on the challan first.'}
          </p>
        )}
        <ul className="mt-2 divide-y divide-neutral-200 dark:divide-neutral-800">
          {lines.map(line => {
            const left = returned ? line.left_quantity : line.left_taxable
            const done = left <= 0 || line.left_taxable <= 0
            return (
              <li key={line.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 py-3">
                <label htmlFor={`line_${line.id}`} className="min-w-0">
                  <span className="block font-medium break-words">{line.description}</span>
                  <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                    {line.quantity} {line.unit} at {rupees(line.rate)}{line.discount_percent > 0 && ` less ${line.discount_percent}%`} · GST {line.gst_rate}%
                    {left < (returned ? line.quantity : line.taxable_value) && !done && ` · ${returned ? `${left} ${line.unit}` : rupees(left)} left`}
                  </span>
                </label>
                {done ? (
                  <span className="text-sm text-neutral-600 dark:text-neutral-400 shrink-0">{returned ? 'All returned' : supplier ? 'Nothing left' : 'Fully credited'}</span>
                ) : (
                  <span className="flex items-center gap-2 shrink-0">
                    {!returned && <span aria-hidden>₹</span>}
                    <input id={`line_${line.id}`} type="number" inputMode="decimal" min="0" max={left} step={returned ? '0.001' : '0.01'} placeholder="0"
                      value={values[line.id] ?? ''}
                      onChange={e => { setValues(v => ({ ...v, [line.id]: e.target.value })); setError('') }}
                      className="w-full sm:w-32 px-3 py-2.5 text-base text-right border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900" />
                    {returned && <span className="w-10 text-sm text-neutral-600 dark:text-neutral-400">{line.unit}</span>}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="note_date" className="block text-sm font-medium mb-2">{supplier ? 'Debit' : 'Credit'} note date *</label>
          <input id="note_date" type="date" required min={invoice.date} value={date} onChange={e => setDate(e.target.value)} className={FIELD} />
        </div>
        <div>
          <label htmlFor="buyer_note" className="block text-sm font-medium mb-2">{supplier ? 'Supplier’s credit note no.' : 'Buyer’s debit note no.'} (optional)</label>
          <input id="buyer_note" value={buyerNote} maxLength={40} onChange={e => setBuyerNote(e.target.value)} className={FIELD} />
          {supplier && <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">You can add it later, when they send it.</p>}
        </div>
        {supplier && buyerNote.trim() && (
          <div>
            <label htmlFor="their_date" className="block text-sm font-medium mb-2">Date on their credit note *</label>
            <input id="their_date" type="date" required min={invoice.date} value={theirDate} onChange={e => setTheirDate(e.target.value)} className={FIELD} />
          </div>
        )}
        {!returned && (
          <div>
            <label htmlFor="reason_code" className="block text-sm font-medium mb-2">Reason *</label>
            <select id="reason_code" value={reason} onChange={e => setReason(e.target.value)} className={FIELD}>
              {Object.entries(reasons).filter(([code]) => code !== '01').map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="note_reason" className="block text-sm font-medium mb-2">Remarks (optional)</label>
          <input id="note_reason" value={notes} maxLength={500} onChange={e => setNotes(e.target.value)}
            placeholder={returned ? 'e.g. damaged sheets' : 'e.g. rate agreed later'} className={FIELD} />
        </div>
      </div>
      {supplier && invoice.claimed && (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Take the GST on this debit note off the input tax credit you claimed for this bill.
        </p>
      )}
      {!supplier && !returned && reason === '02' && invoice.registered && (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Tell the buyer to reverse the GST credit they took on this discount. Without that, your GST on it isn&apos;t reduced.
        </p>
      )}
      {!supplier && date > deadline && (
        <p className="p-4 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-sm text-amber-800 dark:text-amber-300">
          GST on this invoice can usually be lowered only up to {formatDate(deadline)}, or until that year&apos;s annual return is filed if that is earlier. Ask your CA before saving.
        </p>
      )}

      {built.error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">{built.error}</p>
      ) : totals.total_amount > 0 && (
        <dl className="bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 space-y-2 text-sm">
          {[
            ['Taxable value', totals.taxable_value],
            ...(invoice.igst ? [['IGST', totals.igst_amount]] : [['CGST', totals.cgst_amount], ['SGST', totals.sgst_amount]]),
            Math.abs(totals.round_off) >= 0.01 && ['Round off', totals.round_off],
          ].filter(Boolean).map(([label, value]) => (
            <div key={label} className="flex justify-between"><dt>{label}</dt><dd className="tabular-nums">{rupees(value)}</dd></div>
          ))}
          <div className="flex justify-between font-bold text-base pt-2 border-t border-neutral-300 dark:border-neutral-700">
            <dt>{supplier ? 'Less to pay the supplier' : 'Credit to customer'}</dt><dd className="tabular-nums">{rupees(totals.total_amount)}</dd>
          </div>
        </dl>
      )}
      {error && error !== built.error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="flex gap-3">
        <button type="button" onClick={() => router.back()} disabled={saving}
          className="flex-1 py-3 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium disabled:opacity-50">Cancel</button>
        <button type="submit" disabled={saving || !!built.error || !(totals?.total_amount > 0)}
          className="flex-1 py-3 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium disabled:opacity-50">
          {saving ? 'Saving...' : `Save ${note}`}
        </button>
      </div>
    </form>
  )
}
