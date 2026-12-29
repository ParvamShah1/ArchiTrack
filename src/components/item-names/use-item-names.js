'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { getItemNameData } from '@/app/actions/item-names'
import { productKey, realItemName, sameName } from '@/lib/item-name-key'

// Item names (feature 'item_aliases') for challan/quotation forms.
//
// A stock line's description is the name printed for the customer. With the
// feature on, a new stock line starts with the name this customer was last
// billed under for that item (or the name it was found by in the search),
// otherwise empty so the salesperson picks one — the real name is one of the
// choices, never filled in silently.
//
// Lines carry `nameSource`: 'auto' (filled by us — follows the customer if it
// changes), 'picked' or 'typed' (left alone). Lines loaded from a saved
// challan have none, so they're left alone too.

const PICK = '::name::'

// Re-fill 'auto' lines after the customer (so their last-billed names) changed.
function refillAuto(items, lastBilled, inventoryById) {
  let changed = false
  const next = items.map(item => {
    if (!item.inventory_id || item.nameSource !== 'auto') return item
    const inv = inventoryById.get(item.inventory_id)
    if (!inv) return item
    const name = lastBilled[productKey(inv)] || ''
    if (name === item.description) return item
    changed = true
    return { ...item, description: name }
  })
  return changed ? next : items
}

/**
 * enabled    — feature on (and inventory on)
 * customerId — the challan/quotation's customer, '' / null for none
 * inventory  — the form's stock list
 * setItems   — the form's line-items setter (auto lines follow the customer)
 */
export function useItemNames({ enabled, customerId, inventory, setItems }) {
  const [data, setData] = useState({ names: {}, lastBilled: {} })
  const inventoryById = useMemo(() => new Map((inventory || []).map(i => [i.id, i])), [inventory])
  const latest = useRef({ setItems, inventoryById })
  useEffect(() => { latest.current = { setItems, inventoryById } })

  useEffect(() => {
    if (!enabled) return
    let live = true
    getItemNameData(customerId || null).then(d => {
      if (!live || !d) return
      setData(d)
      const { setItems: set, inventoryById: byId } = latest.current
      set?.(prev => refillAuto(prev, d.lastBilled || {}, byId))
    })
    return () => { live = false }
  }, [enabled, customerId])

  function namesFor(inv) {
    return data.names[productKey(inv)] || []
  }

  /** Extra search-only options for "Add from inventory…": one per other name. */
  function searchOptions(labelFor) {
    if (!enabled) return []
    const out = []
    for (const inv of inventory || []) {
      for (const name of namesFor(inv)) {
        out.push({
          value: `${inv.id}${PICK}${name}`,
          label: `${name} — ${labelFor(inv)}`,
          searchText: name,
          searchOnly: true,
        })
      }
    }
    return out
  }

  /** Split a picked option value into the inventory id and the name it was found by. */
  function parsePick(value) {
    const at = String(value).indexOf(PICK)
    if (at === -1) return { inventoryId: value, pickedName: null }
    return { inventoryId: value.slice(0, at), pickedName: value.slice(at + PICK.length) }
  }

  /** Starting description for a new stock line. */
  function startName(inv, pickedName) {
    if (!enabled) return { description: realItemName(inv), nameSource: undefined }
    if (pickedName) return { description: pickedName, nameSource: 'picked' }
    const last = data.lastBilled[productKey(inv)]
    return { description: last || '', nameSource: 'auto' }
  }

  /** Choices for a stock line's name box: last billed, other names, real name. */
  function suggestionsFor(inv) {
    if (!enabled || !inv) return []
    const real = realItemName(inv)
    const last = data.lastBilled[productKey(inv)]
    const out = []
    const push = (description, hint) => {
      if (description && !out.some(s => sameName(s.description, description))) out.push({ description, hint })
    }
    if (last) push(last, sameName(last, real) ? 'Real name · last billed' : 'Last billed')
    for (const n of namesFor(inv)) push(n, '')
    push(real, 'Real name')
    return out
  }

  /** Name choices for a form line (stock lines only). */
  function lineSuggestions(item) {
    return item?.inventory_id ? suggestionsFor(inventoryById.get(item.inventory_id)) : []
  }

  /** "Stock: <real name>" under a stock line's name box — staff only, never printed. */
  function stockCaption(item) {
    if (!enabled || !item?.inventory_id) return null
    const inv = inventoryById.get(item.inventory_id)
    return inv ? `Stock: ${realItemName(inv)}` : null
  }

  return {
    enabled: !!enabled,
    lineSuggestions,
    stockCaption,
    searchOptions,
    parsePick,
    startName,
    suggestionsFor,
    realName: realItemName,
  }
}
