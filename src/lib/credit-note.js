// Credit note maths. Plain module, shared by the server and the form.
//
// Every line comes from a tax invoice line. Goods returned credit a quantity at
// what is still billed for it; a rate reduction credits an amount before GST.

import { computeInvoiceLine } from '@/lib/gst'
import { challanInvoiceLines } from '@/lib/challan-invoice'
import { returnLineKey } from '@/lib/returns'

// Tally's "Reason for issuing note"
export const CREDIT_REASONS = {
  '01': 'Sales return',
  '02': 'Post sale discount',
  '04': 'Correction in invoice',
  '07': 'Others',
}

const num = (n) => Number(n) || 0
const round2 = (n) => Math.round((num(n) + Number.EPSILON) * 100) / 100
const round3 = (n) => Math.round((num(n) + Number.EPSILON) * 1000) / 1000

/** Invoice lines with what is left to credit. `credited`: lines of its active credit notes. */
export function creditableLines(invoiceItems, credited = []) {
  return invoiceItems.map(i => {
    const mine = credited.filter(c => c.invoice_item_id === i.id)
    return {
      id: i.id,
      description: i.description,
      unit: i.unit,
      quantity: num(i.quantity),
      rate: num(i.rate),
      discount_percent: num(i.discount_percent),
      gst_rate: num(i.gst_rate),
      taxable_value: num(i.taxable_value),
      left_quantity: Math.max(round3(num(i.quantity) - mine.reduce((s, c) => s + num(c.quantity), 0)), 0),
      left_taxable: Math.max(round2(num(i.taxable_value) - mine.reduce((s, c) => s + num(c.taxable_value), 0)), 0),
    }
  })
}

/**
 * The credit note for what was typed. values: { [invoice line id]: quantity
 * (kind 'return') or amount before GST (kind 'rate') }. leftTotal: invoice
 * total less earlier credit notes. Returns { items, totals } or { error }.
 */
export function buildCreditNote({ lines, kind, values, igst, leftTotal }) {
  const items = []
  let everything = true
  for (const line of lines) {
    const typed = values?.[line.id]
    const value = kind === 'return' ? round3(typed) : round2(typed)
    if (typed !== undefined && typed !== '' && !Number.isFinite(Number(typed))) return { error: `Enter a number for "${line.description}"` }
    if (value < 0) return { error: `"${line.description}" can't be below zero` }
    if (value === 0) {
      if (line.left_taxable > 0) everything = false
      continue
    }

    let taxable = value
    let priced = { quantity: null, unit: null, rate: null, discount_percent: 0 }
    if (kind === 'return') {
      if (value > line.left_quantity) return { error: `Only ${line.left_quantity} ${line.unit} of "${line.description}" is left to return` }
      taxable = value === line.left_quantity ? line.left_taxable : round2(line.left_taxable * value / line.left_quantity)
      // The invoice's own rate, unless an earlier credit note lowered it
      const asInvoiced = { quantity: value, unit: line.unit, rate: line.rate, discount_percent: line.discount_percent }
      priced = Math.abs(computeInvoiceLine(asInvoiced).taxable_value - taxable) <= 0.02
        ? asInvoiced
        : { quantity: value, unit: line.unit, rate: Math.round(taxable / value * 10000) / 10000, discount_percent: 0 }
    } else if (value > line.left_taxable) {
      return { error: `Only ₹${line.left_taxable.toLocaleString('en-IN')} of "${line.description}" is left to credit` }
    }
    if (taxable < line.left_taxable) everything = false
    if (taxable <= 0) continue

    items.push({
      invoice_item_id: line.id,
      sl_no: items.length + 1,
      ...priced,
      ...computeInvoiceLine({ quantity: 1, rate: taxable, gst_rate: line.gst_rate }, igst),
    })
  }

  const add = (key) => round2(items.reduce((s, i) => s + i[key], 0))
  const sums = { taxable_value: add('taxable_value'), cgst_amount: add('cgst_amount'), sgst_amount: add('sgst_amount'), igst_amount: add('igst_amount') }
  const exact = round2(sums.taxable_value + sums.cgst_amount + sums.sgst_amount + sums.igst_amount)
  // Rounded like invoices; the last credit takes exactly what is left
  const total_amount = items.length && everything ? round2(leftTotal) : Math.min(Math.round(exact), round2(leftTotal))
  return { items, totals: { ...sums, round_off: round2(total_amount - exact), total_amount } }
}

/**
 * Which invoice lines a goods return belongs to: { quantities: { [line id]: quantity }, missing }.
 * `missing` names goods that aren't on the invoice under the same name.
 */
export function matchReturn(lines, challan, returnItems) {
  const name = (t) => String(t || '').trim().toLowerCase().replace(/\s+/g, ' ')
  const quantities = {}
  const missing = []
  for (const back of returnItems) {
    const pieces = num(back.quantity)
    const item = (challan.challan_items || []).find(i => returnLineKey(i) === returnLineKey(back) && num(i.quantity) > 0)
    // The same sheets in the invoice's unit, e.g. sq.ft
    const [billed] = item
      ? challanInvoiceLines({ challan_items: [{ ...item, quantity: pieces, pending_quantity: 0, amount: num(item.amount) * pieces / num(item.quantity) }] })
      : []

    const inUnit = (line) => (billed && line.unit === billed.unit ? billed.quantity : ['NOS', 'PCS'].includes(line.unit) ? pieces : null)
    const options = lines
      .filter(l => name(l.description) === name(back.description) && inUnit(l) !== null)
      .sort((a, b) => Math.abs(a.rate - num(billed?.rate)) - Math.abs(b.rate - num(billed?.rate)))
    let share = 1
    for (const line of options) {
      const free = round3(line.left_quantity - num(quantities[line.id]))
      const want = round3(inUnit(line) * share)
      const take = Math.min(want, free)
      if (take <= 0) continue
      quantities[line.id] = round3(num(quantities[line.id]) + take)
      share = want > 0 ? share * (1 - take / want) : 0
      if (share < 0.0005) break
    }
    if (share >= 0.0005) missing.push(back.description)
  }
  return { quantities, missing }
}

/** Last date a credit note can lower GST: 30 November after the invoice's financial year, or earlier once that year's annual return is filed. */
export function gstCreditDeadline(invoiceDate) {
  const [y, m] = String(invoiceDate).split('-').map(Number)
  return `${m >= 4 ? y + 1 : y}-11-30`
}
