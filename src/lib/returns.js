// Goods returns against a challan — shared helpers (plain module, no server
// imports, so client components can use it too).
//
// challan_items rows are replaced whenever a challan is edited, so a return
// line is matched to the challan by its stock item + description, never by
// challan_items.id. Lines on one challan with the same key are merged.

export function returnLineKey(line) {
  return `${line.inventory_id || ''}|${String(line.description || '').trim().toLowerCase()}`
}

// Goods still pending on a line haven't been delivered, so they can't come back
const pendingOf = (item) => Math.max(0, Number(item.pending_quantity) || 0)

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100

/**
 * What can still be returned from a challan, one entry per line key:
 *   { key, description, inventory_id, delivered, returned, returnable, rate }
 * `rate` is the value of one unit as billed (line amount ÷ quantity), so line
 * discounts and sq.ft pricing are already in it.
 */
export function returnableLines(challanItems = [], previousReturnItems = []) {
  const byKey = new Map()
  for (const item of challanItems) {
    const qty = Number(item.quantity) || 0
    if (qty <= 0) continue
    const key = returnLineKey(item)
    const row = byKey.get(key) || {
      key,
      description: item.description,
      inventory_id: item.inventory_id || null,
      billed: 0,
      delivered: 0,
      amount: 0,
      returned: 0,
    }
    row.billed += qty
    row.delivered += Math.max(qty - pendingOf(item), 0)
    row.amount += Number(item.amount) || 0
    byKey.set(key, row)
  }
  for (const r of previousReturnItems) {
    const row = byKey.get(returnLineKey(r))
    if (row) row.returned += Number(r.quantity) || 0
  }
  return [...byKey.values()].filter(row => row.delivered > 0).map(row => ({
    key: row.key,
    description: row.description,
    inventory_id: row.inventory_id,
    delivered: row.delivered,
    returned: row.returned,
    returnable: Math.max(row.delivered - row.returned, 0),
    rate: row.amount / row.billed,
  }))
}

/**
 * Value of a return, following the challan's own maths: line value, plus the
 * challan's GST at the same rates, less the same share of any whole-bill
 * discount. Transport and labour are not refunded. Total is rounded to the
 * rupee, like challan totals.
 */
export function returnTotals(challan, lines) {
  const subtotal = round2(lines.reduce((s, l) => s + (Number(l.amount) || 0), 0))
  const cgst = round2(subtotal * (Number(challan.cgst_percentage) || 0) / 100)
  const sgst = round2(subtotal * (Number(challan.sgst_percentage) || 0) / 100)
  const igst = round2(subtotal * (Number(challan.igst_percentage) || 0) / 100)

  const gross =
    (Number(challan.subtotal) || 0) +
    (Number(challan.transport_charges) || 0) +
    (Number(challan.labour_charges) || 0) +
    (Number(challan.cgst_amount) || 0) +
    (Number(challan.sgst_amount) || 0) +
    (Number(challan.igst_amount) || 0)
  const discount = Number(challan.lumpsum_discount) || 0
  const discountShare = gross > 0 ? Math.min(discount / gross, 1) : 0

  const total = Math.max(Math.round((subtotal + cgst + sgst + igst) * (1 - discountShare)), 0)
  return { subtotal, cgst_amount: cgst, sgst_amount: sgst, igst_amount: igst, total_amount: total }
}
