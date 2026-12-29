// A customer's accounting ledger: opening balance + tax invoices − receipts.
// Kept apart from the operations ledger (challans − payments). It is returned in
// the same shape, so both use one screen and one PDF.

const num = (n) => Number(n) || 0
export const money = (n) => Math.round(num(n) * 100) / 100
const total = (rows, key) => money(rows.reduce((s, r) => s + num(r[key]), 0))
const iso = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10)

export const todayIndia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

/** The ledger's period filter as { start, end } dates; null = no limit. */
export function ledgerRange({ filter = 'all', year, startDate, endDate } = {}, today = todayIndia()) {
  const [y, m, d] = today.split('-').map(Number)
  switch (filter) {
    case 'last7days': return { start: iso(y, m - 1, d - 7), end: null }
    case 'thisMonth': return { start: iso(y, m - 1, 1), end: null }
    case 'lastMonth': return { start: iso(y, m - 2, 1), end: iso(y, m - 1, 0) }
    case 'year': return year ? { start: `${year}-01-01`, end: `${year}-12-31` } : { start: null, end: null }
    case 'custom': return { start: startDate || null, end: endDate || null }
    default: return { start: null, end: null }
  }
}

/** Amount of each invoice already matched to receipts: Map(invoice id → amount). */
export function paidByInvoice(receipts) {
  const paid = new Map()
  for (const r of receipts) {
    for (const a of r.allocations || []) paid.set(a.invoice_id, money(num(paid.get(a.invoice_id)) + num(a.amount)))
  }
  return paid
}

export function paymentStatus(totalAmount, paid) {
  const due = money(num(totalAmount) - num(paid))
  return { paid: money(paid), due, status: due <= 0 ? 'Paid' : num(paid) > 0 ? 'Part paid' : 'Unpaid' }
}

// One site if everything agrees, else null (no site, or several)
const oneSite = (ids) => {
  const sites = [...new Set(ids.map(id => id || null))]
  return sites.length === 1 ? sites[0] : null
}

/**
 * invoices: active ones, [{ id, invoice_number, invoice_date, total_amount, source_challan_ids }]
 * receipts: active ones, [{ id, receipt_number, receipt_date, amount, payment_method, reference_no, notes,
 *   allocations: [{ invoice_id, amount }], payment: { site_id, challan_id, challan_ids } }]
 * opening: { balance_type, amount, as_on_date } or null
 * siteOfChallan: Map(challan id → site id)
 */
export function buildAccountingLedger({ invoices, receipts, opening, siteOfChallan = new Map() }, filters = {}, today) {
  const { start, end } = ledgerRange(filters, today)
  const siteId = filters.siteId || null
  const paid = paidByInvoice(receipts)

  const invoiceRows = invoices.map(i => ({
    id: i.id,
    challan_number: i.invoice_number, // names the shared screen and PDF use
    date: i.invoice_date,
    total_amount: num(i.total_amount),
    site_id: oneSite((i.source_challan_ids || []).map(c => siteOfChallan.get(c))) || null,
    source_challan_ids: i.source_challan_ids || [],
    ...paymentStatus(i.total_amount, paid.get(i.id)),
  }))
  const invoiceById = new Map(invoiceRows.map(i => [i.id, i]))

  const receiptRows = receipts.map(r => {
    const matched = (r.allocations || []).filter(a => invoiceById.has(a.invoice_id))
    const challanIds = r.payment?.challan_ids?.length ? r.payment.challan_ids : r.payment?.challan_id ? [r.payment.challan_id] : []
    const site = matched.length ? oneSite(matched.map(a => invoiceById.get(a.invoice_id).site_id))
      : r.payment?.site_id || oneSite(challanIds.map(c => siteOfChallan.get(c)))
    return {
      id: r.id,
      receipt_number: r.receipt_number,
      payment_date: r.receipt_date,
      amount: num(r.amount),
      payment_method: r.payment_method,
      reference_no: r.reference_no,
      notes: r.notes,
      site_id: site || null,
      invoices: matched.map(a => ({ number: invoiceById.get(a.invoice_id).challan_number, amount: num(a.amount) })),
      on_account: money(num(r.amount) - total(matched, 'amount')),
    }
  })

  const inPeriod = (date) => (!start || date >= start) && (!end || date <= end)
  const atSite = (row) => !siteId || row.site_id === siteId
  const newest = (key) => (a, b) => String(b[key]).localeCompare(String(a[key]))

  const shownInvoices = invoiceRows.filter(i => atSite(i) && inPeriod(i.date)).sort(newest('date'))
  const shownReceipts = receiptRows.filter(r => atSite(r) && inPeriod(r.payment_date)).sort(newest('payment_date'))

  // The opening balance belongs to the whole account, not to one site
  const openingAmount = !siteId && opening && (!end || opening.as_on_date <= end)
    ? (opening.balance_type === 'credit' ? -1 : 1) * num(opening.amount) : 0
  let openingBalance = openingAmount || null
  if (start) {
    openingBalance = money(openingAmount
      + total(invoiceRows.filter(i => atSite(i) && i.date < start), 'total_amount')
      - total(receiptRows.filter(r => atSite(r) && r.payment_date < start), 'amount'))
  }

  const billed = total(shownInvoices, 'total_amount')
  const received = total(shownReceipts, 'amount')
  return {
    invoices: shownInvoices,
    receipts: shownReceipts,
    total_billed: billed,
    total_paid: received,
    opening_balance: openingBalance,
    opening_as_on: opening?.as_on_date || null,
    total_pending: money((openingBalance || 0) + billed - received),
    period_start: start,
    period_end: end,
  }
}
