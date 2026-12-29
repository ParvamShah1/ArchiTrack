'use client'

import { useEffect, useRef, useState } from 'react'
import { joinDiscount, splitDiscount } from '@/lib/laminate-rate'

const UNITS = [
  { key: 'percent', label: '%' },
  { key: 'sheet', label: '₹ per sheet' },
]

// Discount number plus what it means. Posts one text, `discount` ("10%",
// "₹50 per sheet"). Anything typed that isn't just a number is kept as typed.
export default function DiscountInput({ defaultValue = '', className = '' }) {
  const [{ value, unit }, setState] = useState(() => splitDiscount(defaultValue))
  const hidden = useRef(null)

  // form.reset() after adding an entry doesn't reach React state
  useEffect(() => {
    const form = hidden.current?.form
    const clear = () => setState(splitDiscount(defaultValue))
    form?.addEventListener('reset', clear)
    return () => form?.removeEventListener('reset', clear)
  }, [defaultValue])

  return (
    <div className="flex gap-2">
      <input
        type="text"
        id="discount"
        maxLength={24}
        autoComplete="off"
        value={value}
        onChange={(e) => setState({ value: e.target.value, unit })}
        className={`flex-1 min-w-0 px-4 py-3 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand ${className}`}
        placeholder={unit === 'sheet' ? 'e.g., 50' : 'e.g., 10'}
      />
      <div role="group" aria-label="Discount type" className="flex flex-shrink-0 rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
        {UNITS.map(u => (
          <button
            key={u.key}
            type="button"
            aria-pressed={unit === u.key}
            onClick={() => setState({ value, unit: u.key })}
            className={`px-3 min-h-[44px] text-sm font-medium whitespace-nowrap transition-colors ${
              unit === u.key ? 'bg-brand text-brand-contrast' : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5'
            }`}
          >
            {u.label}
          </button>
        ))}
      </div>
      <input ref={hidden} type="hidden" name="discount" value={joinDiscount(value, unit)} />
    </div>
  )
}
