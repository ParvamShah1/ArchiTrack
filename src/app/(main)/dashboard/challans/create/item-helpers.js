// Small things the challan and quotation forms share, on a phone and on a computer.

import { formatDate } from '@/lib/utils'
import { parseArea, parseWood, rateUnitSuffix, resolveRateUnit } from '@/lib/units'
import { realItemName } from '@/lib/item-name-key'

export const PAY_METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Card', 'Other']

export const money = (n) => '₹' + (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })

// A box still holding its starting 0 reads like an empty one
export const faint = (v) => (parseFloat(v) ? '' : 'text-neutral-500 dark:text-neutral-500')

export const siteName = (x) => `${x.address}${x.flat_number ? ` (${x.flat_number})` : ''}`

export function unitOptions(item) {
  const list = [['piece', 'pc']]
  if (!item.wood && item.area) list.push(['sqft', 'sqft'], ['sqmtr', 'sqmtr'])
  if (item.wood) list.push(['rft', 'rft'])
  if (item.wood?.cftPerPiece) list.push(['cft', 'cft'])
  return list
}

// What the rate works out to per piece, and the rate it was last sold at
export function rateHints(item) {
  const lines = []
  const rate = parseFloat(item.rate) || 0
  if (item.rate_unit === 'sqft' && item.area) {
    lines.push(`${item.area.sqft} sqft/pc → ₹${(rate * item.area.sqft).toFixed(2)}/pc`)
  }
  if (item.rate_unit === 'sqmtr' && item.area) {
    lines.push(`${item.area.sqm.toFixed(3)} sqmtr/pc → ₹${(rate * item.area.sqm).toFixed(2)}/pc`)
  }
  if (item.rate_unit === 'rft' && item.wood) {
    lines.push(`${item.wood.lengthFt} ft/pc → ₹${(rate * item.wood.lengthFt).toFixed(2)}/pc`)
  }
  if (item.rate_unit === 'cft' && item.wood?.cftPerPiece) {
    lines.push(`${item.wood.cftPerPiece.toFixed(3)} cft/pc → ₹${(rate * item.wood.cftPerPiece).toFixed(2)}/pc`)
  }
  if (item.recalled && Number(item.rate) === Number(item.recalled.rate)) {
    lines.push(`Last: ₹${item.recalled.rate}${rateUnitSuffix(item.recalled.rate_unit)}${item.recalled.date ? ` · ${formatDate(item.recalled.date)}` : ''}`)
  }
  return lines
}

// A stock option as a row: name, then stock and the rate it would start at.
// `f` is the object the form hands to its screen.
export function stockDescriber(f) {
  const byId = new Map(f.inventory.map(i => [i.id, i]))
  return (option) => {
    const { inventoryId, pickedName } = f.itemNames.parsePick(option.value)
    const inv = byId.get(inventoryId)
    const real = realItemName(inv)
    const last = f.recallRate(inventoryId, f.itemNames.startName(inv, pickedName).description)
    const unit = last && resolveRateUnit(last.rate_unit, { area: parseArea(inv.measurement), wood: parseWood(pickedName) || parseWood(real) })
    return {
      title: pickedName || real,
      sub: [
        pickedName && real,
        f.multiWarehouse && inv.warehouse?.name,
        `${inv.quantity} in stock`,
        last && `₹${last.rate}${rateUnitSuffix(unit) || '/pc'}`,
      ].filter(Boolean).join(', '),
      added: f.items.some(it => it.inventory_id === inventoryId),
    }
  }
}
