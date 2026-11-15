// "Save walk-in customers" (per-tenant opt-in, tenants.save_walkin_customers).
//
// When on, a walk-in receipt is linked to a customer row so repeat buyers
// build up a history under Customers. Walk-ins pay at the counter, so each
// linked receipt also gets a linked payment for its full amount
// (challans.linked_payment_id) — billed and paid cancel out and the customer's
// balance never shows the walk-in as owed. Editing/deleting the receipt
// already rebuilds/removes the linked payment (see actions/challans.js).
//
// Not a 'use server' file: helpers take the caller's (RLS) Supabase client and
// a tenant id the caller already resolved; they must not be callable directly.

/** Last 10 digits of a phone number, for matching "98765 43210" to "+919876543210". */
export function phoneDigits(phone) {
  return (phone || '').replace(/\D/g, '').slice(-10)
}

export async function isWalkinSavingEnabled(supabase, tenantId) {
  const { data } = await supabase
    .from('tenants')
    .select('save_walkin_customers')
    .eq('id', tenantId)
    .maybeSingle()
  return data?.save_walkin_customers === true
}

/**
 * Pick the customer a walk-in receipt belongs to, creating one if needed.
 *   1. The customer picked from the suggestions (must belong to this tenant)
 *   2. An existing customer with the same phone number
 *   3. With no phone: an existing phone-less customer with the exact same name
 *   4. Otherwise a new customer, flagged is_walkin
 * Returns the customer id, or null if there's no name to save.
 */
export async function resolveWalkinCustomer(supabase, tenantId, { selectedId, name, phone, address }) {
  if (selectedId) {
    const { data } = await supabase
      .from('customers')
      .select('id')
      .eq('id', selectedId)
      .eq('tenant_id', tenantId)
      .maybeSingle()
    if (data) return data.id
  }

  const cleanName = (name || '').trim()
  if (!cleanName) return null
  const cleanPhone = (phone || '').trim()
  const digits = phoneDigits(cleanPhone)

  if (digits.length === 10) {
    // Narrow by the last 4 digits in SQL (contiguous even in "98765 43210"),
    // then compare the normalised numbers.
    const { data: candidates } = await supabase
      .from('customers')
      .select('id, phone')
      .eq('tenant_id', tenantId)
      .ilike('phone', `%${digits.slice(-4)}%`)
    const match = (candidates || []).find(c => phoneDigits(c.phone) === digits)
    if (match) return match.id
  } else if (!cleanPhone) {
    const { data: sameName } = await supabase
      .from('customers')
      .select('id, phone')
      .eq('tenant_id', tenantId)
      .ilike('name', cleanName.replace(/[%_]/g, ''))
    const match = (sameName || []).find(c => !c.phone)
    if (match) return match.id
  }

  const { data: created, error } = await supabase
    .from('customers')
    .insert([{
      tenant_id: tenantId,
      name: cleanName,
      phone: cleanPhone || null,
      address_line1: (address || '').trim() || null,
      is_walkin: true,
    }])
    .select('id')
    .single()
  if (error) throw new Error('Failed to save walk-in customer: ' + error.message)
  return created.id
}

/** Record the "paid at counter" payment for a linked walk-in receipt. Returns its id. */
export async function recordWalkinPayment(supabase, tenantId, { customerId, amount, date, receiptNumber }) {
  const { data, error } = await supabase
    .from('payments')
    .insert([{
      tenant_id: tenantId,
      customer_id: customerId,
      amount,
      payment_date: date,
      payment_method: 'Cash',
      notes: `Paid at counter — Walk-in Receipt #${receiptNumber}`,
    }])
    .select('id')
    .single()
  if (error) throw new Error('Failed to record walk-in payment: ' + error.message)
  return data.id
}
