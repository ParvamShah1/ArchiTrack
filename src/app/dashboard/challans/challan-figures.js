// Figures shown on screen for a challan. Same sums as the printed copy.

export const money = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export const shortDate = (d) => {
  const date = new Date(d)
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })
}

// Walk-in receipt only part paid at the counter (advance above zero, below
// total): the amount still due. 0 for everything else.
export function receiptDue(challan) {
  if (!challan.is_walkin) return 0
  const paid = Number(challan.advance_paid) || 0
  const due = (Number(challan.total_amount) || 0) - paid
  return paid > 0 && due > 0.005 ? due : 0
}

// Walk-in receipt paid in full at the counter
export function receiptPaid(challan) {
  if (!challan.is_walkin) return false
  const paid = Number(challan.advance_paid) || 0
  return paid > 0 && (Number(challan.total_amount) || 0) - paid <= 0.005
}

/** Subtotal, tax, charges, discount and round off, in the printed order. */
export function challanTotals(challan) {
  const n = (k) => Number(challan[k]) || 0
  const charges = [
    n('transport_charges') > 0 && { label: 'Transport', value: money(n('transport_charges')) },
    n('labour_charges') > 0 && { label: 'Labour', value: money(n('labour_charges')) },
  ]
  const roundOff = n('total_amount') - (n('subtotal') + n('transport_charges') + n('labour_charges')
    + n('cgst_amount') + n('sgst_amount') + n('igst_amount') - n('lumpsum_discount'))
  return [
    { label: 'Subtotal', value: money(n('subtotal')) },
    ...(challan.tax_includes_charges ? charges : []),
    ...['cgst', 'sgst', 'igst'].map(t => n(`${t}_percentage`) > 0 && {
      label: `${t.toUpperCase()} ${n(`${t}_percentage`)}%`, value: money(n(`${t}_amount`)),
    }),
    ...(challan.tax_includes_charges ? [] : charges),
    n('lumpsum_discount') > 0 && { label: 'Discount', value: `− ${money(n('lumpsum_discount'))}` },
    Math.abs(roundOff) >= 0.01 && { label: 'Round off', value: `${roundOff >= 0 ? '+' : '−'} ${money(Math.abs(roundOff))}` },
  ].filter(Boolean)
}

/** "Paid by UPI" and "Still to pay" (less goods returned); empty when nothing was paid on the challan. */
export function challanPaid(challan, returned = 0) {
  const paid = Number(challan.advance_paid) || 0
  if (paid <= 0) return []
  const due = Math.max(0, (Number(challan.total_amount) || 0) - returned - paid)
  return [
    { label: `Paid${challan.advance_payment_method ? ` by ${challan.advance_payment_method}` : ''}`, value: money(paid) },
    { label: 'Still to pay', value: money(due), bad: due > 0 },
  ]
}
