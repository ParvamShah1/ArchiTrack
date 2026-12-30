// GST purchase bills (accounting module). Pure functions, used by the form and
// by the server when saving.
import { isGstRate, summariseInvoice } from './gst'

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100

/** The optional boxes on a bill, as Tally names them. Saved together in `details`. */
export const BILL_DETAILS = [
  ['order_no', 'Order No.'],
  ['receipt_note_no', 'Receipt Note No.'],
  ['payment_terms', 'Mode/Terms of Payment'],
  ['other_references', 'Other Reference(s)'],
  ['despatched_through', 'Dispatched through'],
  ['lr_no', 'Carrier LR No.'],
  ['vehicle_no', 'Vehicle No.'],
  ['eway_bill_no', 'e-Way Bill No.'],
]

/** Largest difference from the worked-out total that counts as rounding (₹). */
export const MAX_ROUND_OFF = 10

/**
 * Totals of a bill. `printedTotal` is the total on the supplier's paper, when it
 * was rounded differently from ours: the difference goes to round off.
 */
export function billTotals(items, igst, printedTotal = null) {
  const totals = summariseInvoice(items, igst)
  if (printedTotal === null || printedTotal === undefined || printedTotal === '') return totals
  const printed = round2(printedTotal)
  const before = round2(totals.total_amount - totals.round_off)
  const diff = round2(printed - before)
  if (!Number.isFinite(printed) || Math.abs(diff) > MAX_ROUND_OFF) {
    return { ...totals, error: `The items add up to ₹${before.toFixed(2)}, but the bill total typed is ₹${Number.isFinite(printed) ? printed.toFixed(2) : printedTotal}. Check the items, rates and GST.` }
  }
  return { ...totals, round_off: diff, total_amount: printed }
}

/** Bill lines from recorded purchases: same item, rate and GST become one line; transport is its own line. */
export function billLinesFromPurchases(purchases) {
  const lines = new Map()
  const add = (line) => {
    const key = `${line.description.toLowerCase()}|${line.rate}|${line.gst_rate}`
    const same = lines.get(key)
    if (same) same.quantity = Math.round((same.quantity + line.quantity) * 1000) / 1000
    else lines.set(key, line)
  }
  for (const p of purchases) {
    const pct = round2((Number(p.cgst_percentage) || 0) + (Number(p.sgst_percentage) || 0))
    const gst_rate = pct > 0 && isGstRate(pct) ? pct : 18
    for (const it of p.purchase_items || []) {
      add({ description: it.description, quantity: Number(it.quantity), rate: Number(it.rate) || 0, unit: 'NOS', gst_rate })
    }
    const transport = Number(p.transport_charges) || 0
    // Recorded with GST only on the goods: transport stays without
    if (transport > 0) add({ description: 'Transport charges', quantity: 1, rate: transport, unit: 'OTH', gst_rate: pct > 0 && !p.tax_includes_charges ? 0 : gst_rate })
  }
  return [...lines.values()]
}

/** 'YYYY-MM-DD' + days */
export function addDays(date, days) {
  const d = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return ''
  d.setUTCDate(d.getUTCDate() + Number(days))
  return d.toISOString().slice(0, 10)
}

export const lockedPurchaseError = (bill) =>
  `This purchase is on GST bill ${bill.entry_number}. Cancel that bill first.`
