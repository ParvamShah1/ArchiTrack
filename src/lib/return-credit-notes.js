// Table missing until accounting_credit_notes.sql is applied
const isMissing = (error) => error.code === '42P01' || error.code === 'PGRST205'

/** Active credit notes, of a customer or of these invoices. Returns { data } or { error }. */
export async function activeCreditNotes(supabase, tenantId, { customerId, invoiceIds }) {
  let query = supabase
    .from('credit_notes')
    .select('id, note_number, note_date, kind, reason_code, total_amount, invoice_id')
    .eq('tenant_id', tenantId)
    .eq('status', 'active')
    .order('note_date')
  query = customerId ? query.eq('customer_id', customerId) : query.in('invoice_id', invoiceIds)
  const { data, error } = await query
  if (error) return isMissing(error) ? { data: [] } : { error }
  return { data }
}

/**
 * The active credit note each goods return is on: { [return id]: { id, note_number } }.
 */
export async function creditNotesOfReturns(supabase, tenantId, returnIds) {
  if (!returnIds.length) return {}
  const { data, error } = await supabase
    .from('credit_notes')
    .select('id, note_number, source_return_ids')
    .eq('tenant_id', tenantId)
    .eq('status', 'active')
    .overlaps('source_return_ids', returnIds)
  if (error) {
    if (isMissing(error)) return {}
    throw new Error(error.message)
  }
  const byReturn = {}
  for (const note of data) {
    for (const id of note.source_return_ids) byReturn[id] = { id: note.id, note_number: note.note_number }
  }
  return byReturn
}
