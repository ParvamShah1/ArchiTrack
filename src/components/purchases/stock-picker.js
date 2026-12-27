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
    <div className="flex-1 min-w-0">
      <label className="field-label">From stock (optional)</label>
      <SearchableSelect
        value=""
        onChange={(id) => { if (id) onPick(options.find(o => o.inventoryId === id)) }}
        disabled={disabled || !options}
        placeholder={disabled ? 'Choose a creditor first' : !options ? 'Loading stock items…' : 'Search stock item…'}
        options={(options || []).map(o => ({ value: o.inventoryId, label: o.name }))}
      />
    </div>
  )
}

/** Small note under a bill line that's linked to stock / a PO. */
export function StockLineNote({ item, skipped = false }) {
  if (skipped) {
    return (
      <p className="mt-1.5 text-[15px] max-md:text-[13px] status-warn">
        Not received, left out of this purchase{item.po_item_id ? ', stays pending on the PO' : ''}
      </p>
    )
  }
  if (!item.inventory_id) return null
  return (
    <p className="mt-1.5 text-[15px] max-md:text-[13px] status-ok">
      Adds to stock{item.po_item_id ? ', from the PO' : ''}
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
