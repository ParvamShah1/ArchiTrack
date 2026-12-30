'use client'

import { useEffect, useState } from 'react'
import SearchableSelect from '@/components/searchable-select'
import { getPurchaseStockOptions } from '@/app/actions/purchases'

// Purchase bills (wholesale, Purchase orders feature): lines picked from stock
// add their quantity to stock when the bill is saved.

/** Stock items for the picker, loaded once when `enabled`. null while loading. */
export function useStockOptions(enabled) {
  const [options, setOptions] = useState(enabled ? null : [])
  useEffect(() => {
    if (!enabled) return
    let live = true
    getPurchaseStockOptions().then(r => { if (live) setOptions(r || []) })
    return () => { live = false }
  }, [enabled])
  return options
}

export function AddFromStock({ options, disabled, onPick }) {
  return (
    <div className="flex-1">
      <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
        Add from stock
      </label>
      <SearchableSelect
        value=""
        onChange={(id) => { if (id) onPick(options.find(o => o.inventoryId === id)) }}
        disabled={disabled || !options}
        placeholder={disabled ? 'Select a creditor first' : !options ? 'Loading stock items…' : 'Search stock item…'}
        options={(options || []).map(o => ({ value: o.inventoryId, label: o.name }))}
      />
    </div>
  )
}

/** Small note under a bill line that's linked to stock / a PO. */
export function StockLineNote({ item, skipped = false }) {
  // Receiving from a PO: how many are still to come
  const due = item.pending ? `${item.pending} to come · ` : ''
  if (skipped) {
    return (
      <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
        {due}Not received · left out of this purchase{item.po_item_id ? ', stays pending on the PO' : ''}
      </p>
    )
  }
  if (!item.inventory_id) return null
  return (
    <p className="mt-1 text-xs text-green-700 dark:text-green-400">
      {due}Adds to stock{item.po_item_id ? ' · from the PO' : ''}
    </p>
  )
}

/** A new bill line for a stock item. */
export function stockLine(option) {
  return {
    id: Date.now() + Math.random(),
    creditor_product_id: null,
    inventory_id: option.inventoryId,
    po_item_id: null,
    description: option.name,
    quantity: 1,
    rate: '',
    amount: 0,
  }
}
