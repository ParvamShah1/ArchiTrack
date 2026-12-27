'use client'

import { deliveredQty } from '@/lib/pending-items'
import { formatQty } from '@/lib/stock-levels'

/** Under a stock line's quantity on the challan forms: how much of it stays pending. */
export default function PendingQty({ item, onChange }) {
  const pending = Number(item.pending) || 0
  return (
    <div className="mt-1.5 text-xs text-amber-700 dark:text-amber-400">
      <label className="flex items-center gap-1.5">
        <span className="whitespace-nowrap">Pending</span>
        <input
          type="number"
          inputMode="numeric"
          min="0"
          max={item.quantity || undefined}
          step="any"
          value={item.pending || ''}
          placeholder="0"
          aria-label="Pending quantity"
          onChange={(e) => onChange(Math.max(0, parseInt(e.target.value) || 0))}
          className="w-full min-w-[56px] px-2 py-1.5 text-base md:text-sm border border-amber-300 dark:border-amber-500/40 rounded-lg md:text-center bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </label>
      {pending > 0 && (
        <p className="mt-1">{formatQty(deliveredQty({ quantity: item.quantity, pending_quantity: pending }))} going now</p>
      )}
    </div>
  )
}
