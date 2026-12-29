// Challans → tax invoice lines. Plain module, shared by server and client.
//
// The invoice's taxable value has to match what the challan billed before GST,
// so every line starts from the challan line's own `amount` (sheet size and line
// discount are already in it), less goods returned. Transport and labour become
// lines of their own. A whole-bill discount is spread over the challan's lines
// as a discount %. Goods still pending are included: the challan bills them.

import { discountedRate } from '@/lib/units'
import { returnLineKey } from '@/lib/returns'

const num = (n) => Number(n) || 0
const roundTo = (n, places) => Math.round((n + Number.EPSILON) * 10 ** places) / 10 ** places

// Challan rate unit → GST unit code
const GST_UNIT = { sqft: 'SQF', sqmtr: 'SQM', rft: 'RFT', cft: 'CFT' }

// Rate that gives `total` for `quantity`: two decimals when that is exact
function rateFor(total, quantity) {
  const exact = total / quantity
  const short = roundTo(exact, 2)
  return Math.abs(short * quantity - total) < 0.005 ? short : roundTo(exact, 6)
}

/** Whole-bill discount as a % of everything on the challan (goods, charges, GST). */
function billDiscountPercent(challan) {
  const gross = num(challan.subtotal) + num(challan.transport_charges) + num(challan.labour_charges)
    + num(challan.cgst_amount) + num(challan.sgst_amount) + num(challan.igst_amount)
  const discount = num(challan.lumpsum_discount)
  return gross > 0 && discount > 0 ? roundTo(Math.min(discount / gross, 1) * 100, 6) : 0
}

/**
 * One challan's invoice lines:
 * [{ description, quantity, unit, rate, discount_percent, charge }].
 * `challan` needs its amounts, challan_items and
 * challan_returns(challan_return_items(inventory_id, description, quantity)).
 */
export function challanInvoiceLines(challan) {
  const discount_percent = billDiscountPercent(challan)

  const returned = new Map()
  for (const r of (challan.challan_returns || []).flatMap(r => r.challan_return_items || [])) {
    const key = returnLineKey(r)
    returned.set(key, (returned.get(key) || 0) + num(r.quantity))
  }

  const lines = []
  for (const item of challan.challan_items || []) {
    const ordered = num(item.quantity)
    if (ordered <= 0) continue

    const key = returnLineKey(item)
    const back = Math.min(returned.get(key) || 0, Math.max(ordered - num(item.pending_quantity), 0))
    if (back > 0) returned.set(key, returned.get(key) - back)
    const pieces = ordered - back
    if (pieces <= 0) continue

    const amount = num(item.amount) * pieces / ordered
    let quantity = pieces
    let unit = 'NOS'
    // Priced by size: bill the area/length, worked back from the line's amount
    const unitRate = discountedRate(item.rate, item.discount_type, item.discount_value)
    if (GST_UNIT[item.rate_unit] && unitRate > 0 && amount > 0) {
      const measured = roundTo(amount / unitRate, 3)
      if (measured > 0) {
        quantity = measured
        unit = GST_UNIT[item.rate_unit]
      }
    }
    lines.push({
      description: String(item.description || '').trim(),
      quantity, unit, rate: rateFor(amount, quantity), discount_percent, charge: false,
    })
  }

  for (const [description, value] of [
    ['Transport charges', num(challan.transport_charges)],
    ['Labour charges', num(challan.labour_charges)],
  ]) {
    if (value > 0) lines.push({ description, quantity: 1, unit: 'NOS', rate: value, discount_percent, charge: true })
  }
  return lines
}

/**
 * Invoice lines for several challans. The same item at the same price becomes
 * one line; at a different price it stays separate (a tax invoice can't average
 * two agreed prices) and is listed in `conflicts`. Transport and labour are
 * added up.
 */
export function invoiceLinesFromChallans(challans) {
  const norm = (t) => t.toLowerCase().replace(/\s+/g, ' ')
  const byKey = new Map()
  const ratesByItem = new Map()

  for (const line of (challans || []).flatMap(challanInvoiceLines)) {
    const name = norm(line.description)
    const key = [line.charge, name, line.charge ? '' : line.rate, line.unit, line.discount_percent].join('|')
    if (!line.charge) {
      const itemKey = `${name}|${line.unit}`
      if (!ratesByItem.has(itemKey)) ratesByItem.set(itemKey, { description: line.description, rates: new Set() })
      ratesByItem.get(itemKey).rates.add(line.rate)
    }
    const same = byKey.get(key)
    if (!same) byKey.set(key, { ...line })
    else if (line.charge) same.rate = roundTo(same.rate + line.rate, 2)
    else same.quantity = roundTo(same.quantity + line.quantity, 3)
  }

  return {
    // Goods first, then transport and labour
    items: [...byKey.values()].sort((a, b) => a.charge - b.charge),
    conflicts: [...ratesByItem.values()]
      .filter(r => r.rates.size > 1)
      .map(r => ({ description: r.description, rates: [...r.rates].sort((a, b) => a - b) })),
  }
}
