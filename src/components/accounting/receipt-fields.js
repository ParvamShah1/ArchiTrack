'use client'

import { formatDate } from '@/lib/utils'
import { money } from '@/lib/accounting-ledger'

export const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`

export const emptyMatch = { mode: 'account', amounts: {} }

/** [{ invoice_id, amount }] to save; nothing when the money is on account. */
export function toAllocations(match) {
  if (match.mode !== 'invoice') return []
  return Object.entries(match.amounts)
    .map(([invoice_id, amount]) => ({ invoice_id, amount: Number(amount) || 0 }))
}

/** Why this can't be saved yet, or null. */
export function matchProblem(match, invoices, received, supplier = false) {
  const word = supplier ? 'bill' : 'invoice'
  if (match.mode !== 'invoice') return null
  const rows = toAllocations(match)
  if (rows.length === 0) return `Pick at least one ${word}, or choose On account`
  for (const row of rows) {
    const invoice = invoices.find(i => i.id === row.invoice_id)
    if (!(row.amount > 0)) return `Enter an amount for ${word} ${invoice?.number}`
    if (money(row.amount) > invoice?.due) return `${supplier ? 'Bill' : 'Invoice'} ${invoice.number} has only ${rupees(invoice.due)} due`
  }
  if (money(rows.reduce((s, r) => s + r.amount, 0)) > money(received)) {
    return `The ${word} amounts add up to more than the money ${supplier ? 'paid' : 'received'}`
  }
  return null
}

/** Shares `received` over these invoices in the order given (oldest first). */
export function fillInvoices(invoices, received) {
  let left = money(received)
  const amounts = {}
  for (const i of invoices) {
    const amount = Math.min(left, i.due)
    if (amount <= 0) break
    amounts[i.id] = String(money(amount))
    left = money(left - amount)
  }
  return amounts
}

/**
 * On account, or against one or more unpaid invoices. invoices: [{ id, number, date, due }], oldest first.
 * supplier: they are a supplier's GST bills and the money is paid, not received.
 */
export function InvoiceMatch({ match, onChange, invoices, received, supplier = false }) {
  const word = supplier ? 'bill' : 'invoice'
  const used = money(toAllocations(match).reduce((s, r) => s + r.amount, 0))
  const left = money(received - used)

  function toggle(invoice) {
    const amounts = { ...match.amounts }
    if (invoice.id in amounts) delete amounts[invoice.id]
    else amounts[invoice.id] = left > 0 ? String(money(Math.min(left, invoice.due))) : ''
    onChange({ ...match, amounts })
  }

  return (
    <div>
      <div className="grid grid-cols-2 gap-1 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
        {[['account', 'On account'], ['invoice', `Against ${word}`]].map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={match.mode === key}
            onClick={() => onChange({ ...match, mode: key })}
            className={`px-2 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              match.mode === key ? 'bg-brand text-brand-contrast shadow-sm' : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {match.mode === 'account' ? (
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-2">
          Lowers the accounting balance. You can match it to {supplier ? 'a bill' : 'an invoice'} later.
        </p>
      ) : invoices.length === 0 ? (
        <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-2">This {supplier ? 'supplier' : 'customer'} has no unpaid {word}s.</p>
      ) : (
        <>
          <div className="mt-2 border border-neutral-200 dark:border-neutral-700 rounded-xl divide-y divide-neutral-200 dark:divide-neutral-700 max-h-64 overflow-y-auto">
            {invoices.map(i => {
              const picked = i.id in match.amounts
              return (
                <div key={i.id} className="flex items-center gap-3 px-3 py-2">
                  <label className="flex flex-1 min-w-0 items-center gap-3 min-h-[44px] cursor-pointer">
                    <input type="checkbox" checked={picked} onChange={() => toggle(i)} className="w-5 h-5 shrink-0 accent-brand" />
                    <span className="min-w-0">
                      <span className="block font-mono text-sm font-semibold">{i.number}</span>
                      <span className="block text-xs text-neutral-500 dark:text-neutral-400">{formatDate(i.date)} · {rupees(i.due)} due</span>
                    </span>
                  </label>
                  {picked && (
                    <input
                      type="number" inputMode="decimal" step="0.01" min="0.01" max={i.due}
                      aria-label={`Amount for ${word} ${i.number}`}
                      value={match.amounts[i.id]}
                      onChange={e => onChange({ ...match, amounts: { ...match.amounts, [i.id]: e.target.value } })}
                      className="w-28 px-3 py-2 text-base text-right border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                    />
                  )}
                </div>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-xs">
            <button
              type="button"
              disabled={!(received > 0)}
              onClick={() => onChange({ ...match, amounts: fillInvoices(invoices, received) })}
              className="py-2 font-medium text-brand disabled:opacity-50"
            >
              Fill oldest first
            </button>
            {used > 0 && left >= 0 && (
              <span className="text-neutral-600 dark:text-neutral-400">{rupees(left)} stays on account</span>
            )}
          </div>
        </>
      )}
    </div>
  )
}

const FIELD = 'w-full px-4 py-2.5 text-base border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900'

/** What to save from ReceiptDetails for this payment method. */
export const receiptDetails = (value, method) => (method === 'Cash' ? {} : {
  bank_account_id: value.bank,
  reference_no: value.reference,
  ...(method === 'Cheque' ? { instrument_date: value.instrumentDate || null, party_bank: value.partyBank } : {}),
})

/** Bank account and cheque/UPI details of a receipt. */
export function ReceiptDetails({ value, onChange, banks, method, supplier = false }) {
  const cash = method === 'Cash'
  return (
    <div className="space-y-4">
      {!cash && banks.length > 0 && (
        <div>
          <label htmlFor="receipt_bank" className="block text-sm font-medium mb-2">{supplier ? 'Paid from' : 'Received in'}</label>
          <select id="receipt_bank" value={value.bank} onChange={e => onChange({ ...value, bank: e.target.value })} className={FIELD}>
            <option value="">Not in these accounts</option>
            {banks.map(b => <option key={b.id} value={b.id}>{b.label}</option>)}
          </select>
        </div>
      )}
      {!cash && (
        <div>
          <label htmlFor="receipt_ref" className="block text-sm font-medium mb-2">
            {method === 'Cheque' ? 'Cheque number' : 'Reference number'} (optional)
          </label>
          <input id="receipt_ref" value={value.reference} maxLength={60}
            onChange={e => onChange({ ...value, reference: e.target.value })} className={FIELD} />
        </div>
      )}
      {method === 'Cheque' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="receipt_cheque_date" className="block text-sm font-medium mb-2">Cheque date (optional)</label>
            <input id="receipt_cheque_date" type="date" value={value.instrumentDate || ''}
              onChange={e => onChange({ ...value, instrumentDate: e.target.value })} className={FIELD} />
          </div>
          {!supplier && <div>
            <label htmlFor="receipt_party_bank" className="block text-sm font-medium mb-2">Customer&apos;s bank (optional)</label>
            <input id="receipt_party_bank" value={value.partyBank || ''} maxLength={100}
              onChange={e => onChange({ ...value, partyBank: e.target.value })} className={FIELD} />
          </div>}
        </div>
      )}
    </div>
  )
}
