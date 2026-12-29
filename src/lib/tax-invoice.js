/**
 * The tax invoice a challan is on ({ id, invoice_number }), or null. From then
 * on the challan counts in accounting, not in operations, so it is locked.
 */
export async function taxInvoiceOf(supabase, tenantId, challan) {
  if (!challan?.tax_invoice_id) return null
  const { data, error } = await supabase
    .from('sales_invoices')
    .select('id, invoice_number')
    .eq('id', challan.tax_invoice_id)
    .eq('tenant_id', tenantId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data
}

export const lockedChallanError = (invoice) =>
  `This challan is on tax invoice ${invoice.invoice_number}. Cancel that invoice first.`
