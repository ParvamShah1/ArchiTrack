'use client'

import { useState } from 'react'

// Optional opening-balance section for the new-customer form.
// "debit" = customer already owes us (previous debt) → recorded as a challan.
// "credit" = customer has an advance / we owe them → recorded as a payment.
export default function OpeningBalanceFields({ todayStr }) {
  const [type, setType] = useState('')

  const options = [
    { value: '', label: 'None' },
    { value: 'debit', label: 'Owes us' },
    { value: 'credit', label: 'Paid in advance' },
  ]

  return (
    <div>
      <p className="section-title mb-2.5" id="opening-balance-label">Opening balance</p>

      {/* Type selector */}
      <input type="hidden" name="opening_balance_type" value={type} />
      <div className="chips" role="group" aria-labelledby="opening-balance-label">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setType(opt.value)}
            aria-pressed={type === opt.value}
            className="chip"
          >
            {opt.label}
          </button>
        ))}
      </div>

      {type && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
          {/* Amount */}
          <div>
            <label htmlFor="opening_balance_amount" className="field-label">Amount (₹)</label>
            <input
              type="number"
              id="opening_balance_amount"
              name="opening_balance_amount"
              required
              min="0.01"
              step="0.01"
              inputMode="decimal"
              className="field tabular-nums"
              placeholder="0.00"
            />
          </div>

          {/* Date */}
          <div>
            <label htmlFor="opening_balance_date" className="field-label">As on date</label>
            <input
              type="date"
              id="opening_balance_date"
              name="opening_balance_date"
              required
              defaultValue={todayStr}
              className="field"
            />
          </div>

          <p className="md:col-span-2 text-[15px] max-md:text-[13px] muted">
            {type === 'debit'
              ? 'Saved as an opening-balance challan: the amount the customer owes.'
              : 'Saved as an advance payment: credit on the customer’s account.'}
          </p>
        </div>
      )}
    </div>
  )
}
