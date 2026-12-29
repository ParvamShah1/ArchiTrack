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

export async function isWalkinSavingEnabled(supabase, tenantId) {
  const { data } = await supabase
    .from('tenants')
    .select('save_walkin_customers')
    .eq('id', tenantId)
    .maybeSingle()
  return data?.save_walkin_customers === true
}

/**
 * Pick the customer a walk-in receipt belongs to. No guessing by phone or name:
 *   1. The customer picked from the suggestions (must belong to this tenant)
 *   2. Editing a receipt that's already linked, name unchanged (ignoring case
 *      and spaces): keep that link, so a phone/address fix doesn't spawn a
 *      duplicate customer
 *   3. Otherwise a new customer, flagged is_walkin
 * Returns the customer id, or null if there's no name to save.
 */
export async function resolveWalkinCustomer(supabase, tenantId, { selectedId, currentId, name, phone, address }) {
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

  if (currentId) {
    const { data: current } = await supabase
      .from('customers')
      .select('id, name')
      .eq('id', currentId)
      .eq('tenant_id', tenantId)
      .maybeSingle()
    const norm = (s) => (s || '').trim().replace(/\s+/g, ' ').toLowerCase()
    if (current && norm(current.name) === norm(cleanName)) return current.id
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
