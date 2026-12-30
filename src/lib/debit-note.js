// Debit notes: the credit note maths turned round. A debit note lowers a
// supplier's GST bill, for goods sent back or a lower rate.
import { buildCreditNote, creditableLines } from './credit-note'

// Tally's "Reason for issuing note"
export const DEBIT_REASONS = {
  '01': 'Purchase return',
  '02': 'Discount after purchase',
  '04': 'Correction in bill',
  '07': 'Others',
}

const num = (n) => Number(n) || 0
const round3 = (n) => Math.round((num(n) + Number.EPSILON) * 1000) / 1000
const name = (t) => String(t || '').trim().toLowerCase().replace(/\s+/g, ' ')

/** Bill lines with what is left to take off. `debited`: lines of its active debit notes. */
export const debitableLines = (billItems, debited = []) =>
  creditableLines(billItems, debited.map(d => ({ ...d, invoice_item_id: d.bill_item_id })))

/** The debit note for what was typed; see buildCreditNote. */
export function buildDebitNote(typed) {
  const built = buildCreditNote(typed)
  if (built.error) return { error: built.error.replace('left to credit', 'left to take off') }
  return { ...built, items: built.items.map(({ invoice_item_id, ...i }) => ({ ...i, bill_item_id: invoice_item_id })) }
}

/**
 * Which bill lines returned goods belong to: { quantities: { [line id]: quantity }, missing }.
 * `missing` names goods not on the bill under the same name, or billed in another unit.
 */
export function matchPurchaseReturn(lines, items) {
  const quantities = {}
  const missing = []
  for (const back of items) {
    let left = num(back.quantity)
    const options = lines
      .filter(l => name(l.description) === name(back.description) && ['NOS', 'PCS'].includes(l.unit))
      .sort((a, b) => Math.abs(a.rate - num(back.rate)) - Math.abs(b.rate - num(back.rate)))
    for (const line of options) {
      const take = Math.min(left, round3(line.left_quantity - num(quantities[line.id])))
      if (take <= 0) continue
      quantities[line.id] = round3(num(quantities[line.id]) + take)
      left = round3(left - take)
    }
    if (left > 0) missing.push(back.description)
  }
  return { quantities, missing }
}

/**
 * True when the supplier already left these goods out of the bill, so no debit
 * note is needed: every item is billed for no more than what was bought less
 * what had gone back before the bill was entered.
 */
export function leftOutOfBill(ret, { billItems, purchaseItems, earlyReturns }) {
  const sum = (rows, item) => rows.filter(r => name(r.description) === name(item.description)).reduce((s, r) => s + num(r.quantity), 0)
  return ret.items.length > 0 && ret.items.every(i => {
    const billed = sum(billItems, i)
    return billed > 0 && billed <= sum(purchaseItems, i) - sum(earlyReturns.flatMap(r => r.items), i) + 0.0005
  })
}
