import { hasModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'

/**
 * The active receipt made from an operations payment, or null. Changing or
 * deleting such a payment would leave the books showing something else.
 * Makes no request for businesses without the accounting module.
 */
export async function receiptOfPayment(supabase, tenantId, paymentId) {
  if (!paymentId || !(await hasModule(MODULES.ACCOUNTING))) return null
  const { data, error } = await supabase
    .from('accounting_receipts')
    .select('id, receipt_number')
    .eq('tenant_id', tenantId)
    .eq('payment_id', paymentId)
    .eq('status', 'active')
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data
}
