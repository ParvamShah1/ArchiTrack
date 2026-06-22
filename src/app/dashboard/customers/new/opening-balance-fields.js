'use client'

import { useState } from 'react'

// Optional opening-balance section for the new-customer form.
// "debit" = customer already owes us (previous debt) → recorded as a challan.
// "credit" = customer has an advance / we owe them → recorded as a payment.
export default function OpeningBalanceFields({ todayStr }) {
  const [type, setType] = useState('')

  const options = [
    { value: '', label: 'None' },
    { value: 'debit', label: 'Owes us (Debit)' },
    { value: 'credit', label: 'Advance (Credit)' },
  ]

  return (
    <div className="border-t border-neutral-200 dark:border-neutral-800 pt-6">
      <label className="block text-sm font-medium mb-2">
        Opening Balance <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
      </label>
      <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-3">
        Carry forward a previous debt or advance for this customer.
      </p>

      {/* Type selector */}
      <input type="hidden" name="opening_balance_type" value={type} />
      <div className="grid grid-cols-3 gap-2 mb-4">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setType(opt.value)}
            className={
              'px-3 py-2 rounded-xl text-sm font-medium border transition-colors ' +
              (type === opt.value
                ? 'bg-brand text-brand-contrast border-brand'
                : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-white/10')
            }
          >
            {opt.label}
          </button>
        ))}
      </div>

      {type && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Amount */}
          <div>
            <label htmlFor="opening_balance_amount" className="block text-sm font-medium mb-2">
              Amount (₹) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              id="opening_balance_amount"
              name="opening_balance_amount"
              required
              min="0.01"
              step="0.01"
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
              placeholder="0.00"
            />
          </div>

          {/* Date */}
          <div>
            <label htmlFor="opening_balance_date" className="block text-sm font-medium mb-2">
              As of Date <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              id="opening_balance_date"
              name="opening_balance_date"
              required
              defaultValue={todayStr}
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
            />
          </div>

          <p className="sm:col-span-2 text-xs text-neutral-500 dark:text-neutral-400">
            {type === 'debit'
              ? 'Recorded as an opening-balance challan (amount the customer owes).'
              : 'Recorded as an advance payment (credit on the customer’s account).'}
          </p>
        </div>
      )}
    </div>
  )
}
