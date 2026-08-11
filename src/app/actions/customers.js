'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getUserRole } from './auth'
import { hasModule } from './modules'
import { MODULES } from '@/lib/modules'
import { validateAccountingParty, stateNameFromCode } from '@/lib/gst'

/**
 * Saves (or clears) the ACCOUNTING-ledger opening balance for a customer.
 * Separate from the operational opening balance, which is still recorded as a
 * challan/payment inside the operational ledger.
 */
async function saveAccountingOpeningBalance(supabase, tenantId, customerId, formData, isAccounting) {
  const type = formData.get('accounting_ob_type')
  const amount = parseFloat(formData.get('accounting_ob_amount')) || 0
  const date = formData.get('accounting_ob_date') || new Date().toISOString().split('T')[0]

  const wanted = isAccounting && (type === 'debit' || type === 'credit') && amount > 0

  if (!wanted) {
    // Clear any previous accounting opening balance
    await supabase
      .from('party_opening_balances')
      .delete()
      .eq('tenant_id', tenantId)
      .eq('customer_id', customerId)
      .eq('ledger', 'accounting')
    return null
  }

  const { error } = await supabase
    .from('party_opening_balances')
    .upsert({
      tenant_id: tenantId,
      customer_id: customerId,
      ledger: 'accounting',
      balance_type: type,
      amount,
      as_on_date: date,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'tenant_id,customer_id,ledger' })

  return error ? error.message : null
}

/**
 * Builds the accounting (GST party) fields from a submitted form.
 * Returns { error } when the customer is marked for accounting but the details
 * are incomplete/invalid, or when the tenant doesn't have the module.
 * Tenants without the module always get is_accounting = false.
 */
async function accountingFieldsFrom(formData) {
  const wantsAccounting = formData.get('is_accounting') === 'true'
  if (!wantsAccounting) {
    // Explicitly cleared so un-ticking the box on edit takes effect
    return { fields: { is_accounting: false } }
  }

  if (!(await hasModule(MODULES.ACCOUNTING))) {
    return { error: 'The accounting module is not enabled for your business' }
  }

  // One identifier per party: GSTIN (registered) or PAN (unregistered)
  const idType = formData.get('tax_id_type') === 'pan' ? 'pan' : 'gstin'
  const idValue = formData.get('tax_id_value')?.toUpperCase().trim() || null

  const fields = {
    is_accounting: true,
    firm_name: formData.get('firm_name')?.trim() || null,
    gstin: idType === 'gstin' ? idValue : null,
    pan: idType === 'pan' ? idValue : null,
    address_line1: formData.get('address_line1')?.trim() || null,
    address_line2: formData.get('address_line2')?.trim() || null,
    city: formData.get('city')?.trim() || null,
    state_code: formData.get('state_code') || null,
    pincode: formData.get('pincode')?.trim() || null,
  }
  fields.state = stateNameFromCode(fields.state_code)

  const invalid = validateAccountingParty(fields)
  if (invalid) return { error: invalid }

  return { fields }
}

// Lightweight list of all customers — used by challan-create / challan-edit dropdowns.
export async function getCustomers() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('name', { ascending: true })

  if (error) {
    console.error('Error fetching customers:', error)
    return []
  }
  return data
}

const CUSTOMERS_PAGE_SIZE = 50

// Paginated + searchable list — used by the customer list view.
// Balance data is now read directly from denormalized columns (kept in sync
// by triggers on challans/payments).
export async function getCustomersPage({ page = 1, search = '', pageSize = CUSTOMERS_PAGE_SIZE } = {}) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const role = await getUserRole()
  const isManager = role === 'owner'

  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * pageSize
  const to = from + pageSize - 1

  let query = supabase
    .from('customers')
    .select('*', { count: 'estimated' })
    .eq('tenant_id', tenantId)

  if (search) {
    // Strip PostgREST OR/ilike meta chars to keep the query safe
    const cleaned = search.replace(/[%_,()]/g, '').trim()
    if (cleaned) {
      query = query.or(`name.ilike.%${cleaned}%,phone.ilike.%${cleaned}%,email.ilike.%${cleaned}%`)
    }
  }

  const { data, count, error } = await query.order('name', { ascending: true }).range(from, to)

  if (error) {
    console.error('Error fetching customers page:', error)
    return { data: [], count: 0, page: safePage, pageSize, isManager }
  }

  const enriched = (data || []).map(c => {
    if (!isManager) return c
    const billed = parseFloat(c.total_billed) || 0
    const paid = parseFloat(c.total_paid) || 0
    return { ...c, total_billed: billed, total_paid: paid, total_pending: billed - paid }
  })

  return { data: enriched, count: count || 0, page: safePage, pageSize, isManager }
}

// Get single customer
export async function getCustomer(id) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return null

  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .single()

  if (error) {
    console.error('Error fetching customer:', error)
    return null
  }

  return data
}

// Create customer
export async function createCustomer(formData) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const accounting = await accountingFieldsFrom(formData)
  if (accounting.error) return { error: accounting.error }

  const customerData = {
    tenant_id: tenantId,
    name: formData.get('name'),
    phone: formData.get('phone'),
    email: formData.get('email') || null,
    ...accounting.fields,
  }

  const { data: customer, error } = await supabase
    .from('customers')
    .insert([customerData])
    .select()
    .single()

  if (error) {
    return { error: error.message }
  }

  // Accounting-ledger opening balance (separate from the operational one below)
  const accObError = await saveAccountingOpeningBalance(
    supabase, tenantId, customer.id, formData, !!accounting.fields.is_accounting
  )
  if (accObError) {
    return { error: `Customer created, but accounting opening balance failed: ${accObError}` }
  }

  // Optional opening balance — a previous debt or advance carried forward.
  // "debit" → the customer already owes us, recorded as a challan (raises billed).
  // "credit" → the customer has an advance, recorded as a payment (raises paid).
  const obType = formData.get('opening_balance_type')
  const obAmount = parseFloat(formData.get('opening_balance_amount')) || 0
  const obDate = formData.get('opening_balance_date') || new Date().toISOString().split('T')[0]

  if ((obType === 'debit' || obType === 'credit') && obAmount > 0) {
    const obError = await recordOpeningBalance(supabase, tenantId, customer, obType, obAmount, obDate)
    if (obError) {
      return { error: `Customer created, but opening balance failed: ${obError}` }
    }
    revalidatePath(`/dashboard/customers/${customer.id}/payments`)
  }

  revalidatePath('/dashboard/customers')
  redirect('/dashboard/customers')
}

// Writes a customer's carried-forward opening balance as either a challan (debit)
// or a payment (credit). Returns an error string on failure, or null on success.
async function recordOpeningBalance(supabase, tenantId, customer, type, amount, date) {
  if (type === 'credit') {
    const { error } = await supabase
      .from('payments')
      .insert([{
        tenant_id: tenantId,
        customer_id: customer.id,
        amount: amount,
        payment_date: date,
        payment_method: 'Other',
        notes: 'Opening balance (advance)',
      }])
    return error ? error.message : null
  }

  // Debit: create an opening-balance challan (no items) so the amount shows as billed.
  const { data: challanNumber, error: numError } = await supabase
    .rpc('next_challan_number', { p_tenant_id: tenantId })

  if (numError) {
    return numError.message
  }

  const { error } = await supabase
    .from('challans')
    .insert([{
      tenant_id: tenantId,
      challan_number: challanNumber,
      customer_name: customer.name,
      customer_id: customer.id,
      phone: customer.phone,
      date: date,
      subtotal: amount,
      total_amount: amount,
      is_walkin: false,
      advance_paid: 0,
      notes: 'Opening balance (previous debt)',
    }])

  return error ? error.message : null
}

// Update customer
export async function updateCustomer(id, formData) {
  const supabase = await createClient()

  const role = await getUserRole()
  if (role === 'viewer') return { error: 'Viewers cannot edit existing records' }

  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const accounting = await accountingFieldsFrom(formData)
  if (accounting.error) return { error: accounting.error }

  const customerData = {
    name: formData.get('name'),
    phone: formData.get('phone'),
    email: formData.get('email') || null,
    ...accounting.fields,
  }

  const { error } = await supabase
    .from('customers')
    .update(customerData)
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) {
    return { error: error.message }
  }

  const accObError = await saveAccountingOpeningBalance(
    supabase, tenantId, id, formData, !!accounting.fields.is_accounting
  )
  if (accObError) {
    return { error: `Customer updated, but accounting opening balance failed: ${accObError}` }
  }

  revalidatePath('/dashboard/customers')
  redirect('/dashboard/customers')
}

// Accounting-ledger opening balance for a customer (null when none set)
export async function getAccountingOpeningBalance(customerId) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return null

  const { data } = await supabase
    .from('party_opening_balances')
    .select('balance_type, amount, as_on_date')
    .eq('tenant_id', tenantId)
    .eq('customer_id', customerId)
    .eq('ledger', 'accounting')
    .maybeSingle()

  return data || null
}

// Delete customer - Manager only
export async function deleteCustomer(id) {
  const supabase = await createClient()

  const role = await getUserRole()

  if (role !== 'owner') {
    return { error: 'Unauthorized: Only owners can delete customers' }
  }

  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { error } = await supabase
    .from('customers')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/customers')
  return { success: true }
}

// Get customer with payment details (manager only)
export async function getCustomerWithPaymentDetails(customerId, filters = {}) {
  const role = await getUserRole()

  if (role !== 'owner') {
    return { error: 'Unauthorized: Owner access required' }
  }

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { data: customer, error: customerError } = await supabase
    .from('customers')
    .select('*')
    .eq('id', customerId)
    .eq('tenant_id', tenantId)
    .single()

  if (customerError) {
    return { error: customerError.message }
  }

  let challanQuery = supabase
    .from('challans')
    .select('*')
    .eq('customer_id', customerId)
    .eq('tenant_id', tenantId)
    .order('date', { ascending: false })

  if (filters.siteId) {
    challanQuery = challanQuery.eq('site_id', filters.siteId)
  }

  let paymentQuery = supabase
    .from('payments')
    .select('amount')
    .eq('customer_id', customerId)
    .eq('tenant_id', tenantId)

  // Payments are not site-linked, so when a site filter is on, pending must be
  // computed against the customer's full billed total (date-filtered, all sites).
  let allBilledQuery = filters.siteId
    ? supabase.from('challans').select('total_amount').eq('customer_id', customerId).eq('tenant_id', tenantId)
    : null

  const filterType = filters.filter || 'all'

  let rangeStart = null
  let rangeEnd = null

  if (filterType !== 'all') {
    const today = new Date()
    const toDateStr = (d) => d.toISOString().split('T')[0]

    switch (filterType) {
      case 'last7days': {
        const start = new Date(today)
        start.setDate(today.getDate() - 7)
        rangeStart = toDateStr(start)
        break
      }

      case 'lastMonth':
        rangeStart = toDateStr(new Date(today.getFullYear(), today.getMonth() - 1, 1))
        rangeEnd = toDateStr(new Date(today.getFullYear(), today.getMonth(), 0))
        break

      case 'thisMonth':
        rangeStart = toDateStr(new Date(today.getFullYear(), today.getMonth(), 1))
        break

      case 'year':
        if (filters.year) {
          rangeStart = toDateStr(new Date(filters.year, 0, 1))
          rangeEnd = toDateStr(new Date(filters.year, 11, 31))
        }
        break

      case 'custom':
        if (filters.startDate) rangeStart = filters.startDate
        if (filters.endDate) rangeEnd = filters.endDate
        break
    }
  }

  if (rangeStart) {
    challanQuery = challanQuery.gte('date', rangeStart)
    paymentQuery = paymentQuery.gte('payment_date', rangeStart)
    if (allBilledQuery) allBilledQuery = allBilledQuery.gte('date', rangeStart)
  }
  if (rangeEnd) {
    challanQuery = challanQuery.lte('date', rangeEnd)
    paymentQuery = paymentQuery.lte('payment_date', rangeEnd)
    if (allBilledQuery) allBilledQuery = allBilledQuery.lte('date', rangeEnd)
  }

  const [challansResult, paymentsResult, allBilledResult] = await Promise.all([
    challanQuery,
    paymentQuery,
    allBilledQuery ?? Promise.resolve(null),
  ])
  const { data: challans, error: challansError } = challansResult
  const { data: payments } = paymentsResult

  if (challansError) {
    return { error: challansError.message }
  }

  const totalBilled = challans?.reduce((sum, challan) =>
    sum + (parseFloat(challan.total_amount) || 0), 0) || 0

  const totalPaid = payments?.reduce((sum, payment) =>
    sum + (parseFloat(payment.amount) || 0), 0) || 0

  // With a site filter, total_billed is site-scoped but payments cover the whole
  // account, so pending is computed against the account-wide billed total.
  const accountBilled = allBilledResult?.data
    ? allBilledResult.data.reduce((sum, c) => sum + (parseFloat(c.total_amount) || 0), 0)
    : totalBilled

  return {
    customer,
    challans: challans || [],
    total_billed: totalBilled,
    total_paid: totalPaid,
    total_pending: accountBilled - totalPaid
  }
}
