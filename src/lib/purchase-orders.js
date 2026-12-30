// Purchase orders (feature 'purchase_orders'): helpers shared by server and
// client. Plain module — no server imports.

export const PO_STATUS = {
  draft: { label: 'Draft', className: 'bg-neutral-100 text-neutral-700 dark:bg-white/10 dark:text-neutral-300' },
  sent: { label: 'Sent', className: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400' },
  partly_received: { label: 'Partly received', className: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400' },
  received: { label: 'Received', className: 'bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-400' },
  closed: { label: 'Closed', className: 'bg-neutral-100 text-neutral-600 dark:bg-white/10 dark:text-neutral-400' },
  cancelled: { label: 'Cancelled', className: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400' },
}

export const OPEN_STATUSES = ['draft', 'sent', 'partly_received']

/** Status of one item on a PO: a partly received PO can hold items that all came and items still to come. */
export function poLineStatus(poStatus, quantity, received) {
  if (['draft', 'closed', 'cancelled'].includes(poStatus)) return poStatus
  if (Number(received) >= Number(quantity)) return 'received'
  return Number(received) > 0 ? 'partly_received' : 'sent'
}

export const PO_NOTES_MAX = 1000

/** Quantity typed in a PO: a number > 0 with up to 2 decimals, else undefined. */
export function parsePOQuantity(text) {
  const s = String(text ?? '').trim()
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return undefined
  const n = Number(s)
  return n > 0 && n <= 1000000 ? n : undefined
}

export function poDate(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
}

/**
 * The WhatsApp message for a PO, in the code-to-code order style, with the
 * lines grouped by product type. `lines` are the ticked lines:
 * [{ description, productType, quantity }].
 */
export function poMessage({ businessName, po, lines, notes }) {
  const date = new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })
  let m = `*From:* ${businessName || 'Business'}\n`
  m += `*To:* ${poSupplierName(po)}\n`
  m += `*PO:* ${po.po_number}\n`
  m += `Date: ${date}\n`
  let n = 0
  for (const [type, group] of groupByType(lines)) {
    m += `\n*${type}*\n`
    for (const l of group) m += `${++n}. ${l.description} - Qty: ${fmt(l.quantity)}\n`
  }
  m += `\n*Total Items: ${lines.length}*`
  m += `\n*Total Quantity: ${fmt(lines.reduce((s, l) => s + Number(l.quantity || 0), 0))}*`
  if (notes?.trim()) m += `\n\n*Note:* ${notes.trim()}`
  return m
}

/** [[productType, lines[]], …] in first-seen order of type, lines kept in order. */
export function groupByType(lines) {
  const groups = new Map()
  for (const l of lines) {
    const t = l.productType || 'Other'
    if (!groups.has(t)) groups.set(t, [])
    groups.get(t).push(l)
  }
  return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))
}

/** Who a PO goes to: its supplier; older sent POs show their company; else "Supplier not set". */
export function poSupplierName(po) {
  const name = po?.creditor_name || po?.creditorName
  if (name) return name
  if (po?.status && po.status !== 'draft' && po?.company_name) return po.company_name
  return 'Supplier not set'
}

function fmt(n) {
  const v = Number(n) || 0
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/\.?0+$/, '')
}

/**
 * Short PO status for a stock-alert item, e.g. "PO-0012 sent 26 Nov 2026",
 * "Partly received 40/100 · PO-0012", "Draft PO-0012". null if no open PO.
 */
export function poStatusText(s) {
  if (!s) return null
  if (s.status === 'draft') return `In draft ${s.poNumber}`
  if (s.status === 'partly_received') return `${s.poNumber}: ${fmt(s.received)}/${fmt(s.quantity)} received`
  return `${s.poNumber} sent ${poDate(s.sentAt)}`
}
