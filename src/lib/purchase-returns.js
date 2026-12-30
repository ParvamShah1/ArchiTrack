// Goods sent back to a supplier (database/accounting_debit_notes.sql). Plain
// module, shared by the server and the form. Lines are matched by stock item and
// description, like customer returns.
import { returnableLines } from './returns'

const num = (n) => Number(n) || 0
const round2 = (n) => Math.round((num(n) + Number.EPSILON) * 100) / 100

/** What can still go back from a purchase, one entry per item. */
export const purchaseReturnLines = (items, returns) =>
  returnableLines(items, returns.flatMap(r => r.items || []))

/**
 * Value of a return: the goods as bought, plus the purchase's own GST on them.
 * Transport is not taken off. All returns together never pass the purchase total.
 */
export function purchaseReturnTotals(purchase, lines, earlier = []) {
  const subtotal = round2(lines.reduce((s, l) => s + num(l.amount), 0))
  const cgst_amount = round2(subtotal * num(purchase.cgst_percentage) / 100)
  const sgst_amount = round2(subtotal * num(purchase.sgst_percentage) / 100)
  const left = round2(num(purchase.total_amount) - earlier.reduce((s, r) => s + num(r.total_amount), 0))
  return { subtotal, cgst_amount, sgst_amount, total_amount: Math.max(Math.min(round2(subtotal + cgst_amount + sgst_amount), left), 0) }
}

export const returnedPurchaseError = (returns) =>
  `Goods from this purchase went back on return ${returns[0].return_number}. Delete that return first.`

// Tables missing until accounting_debit_notes.sql is applied
const isMissing = (error) => ['42P01', 'PGRST205', 'PGRST200'].includes(error.code)

/** Returns of these purchases, or of a creditor's purchases that are not on a GST bill. { data } or { error }. */
export async function loadPurchaseReturns(supabase, tenantId, { purchaseIds, creditorId }) {
  if (purchaseIds && !purchaseIds.length) return { data: [] }
  let query = supabase
    .from('purchase_returns')
    .select(`*, items:purchase_return_items(id, inventory_id, description, quantity, rate, amount)${creditorId ? ', purchase:purchases!inner(id, purchase_number, creditor_id, purchase_bill_id)' : ''}`)
    .eq('tenant_id', tenantId)
    .order('return_date', { ascending: false })
    .order('created_at', { ascending: false })
  query = creditorId
    ? query.eq('purchase.creditor_id', creditorId).is('purchase.purchase_bill_id', null)
    : query.in('purchase_id', purchaseIds)
  const { data, error } = await query
  if (error) return isMissing(error) ? { data: [] } : { error: error.message }
  return { data }
}

/** The active debit note each return is on: { [return id]: { id, note_number } }. */
export async function debitNotesOfReturns(supabase, tenantId, returnIds) {
  if (!returnIds.length) return {}
  const { data, error } = await supabase
    .from('debit_notes')
    .select('id, note_number, source_return_ids')
    .eq('tenant_id', tenantId)
    .eq('status', 'active')
    .overlaps('source_return_ids', returnIds)
  if (error) {
    if (isMissing(error)) return {}
    throw new Error(error.message)
  }
  return Object.fromEntries(data.flatMap(n => n.source_return_ids.map(id => [id, { id: n.id, note_number: n.note_number }])))
}
