'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { featureOffError } from '@/lib/feature-guard'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { can, permissionError } from '@/lib/permission-guard'
import { getReturnsForCustomer } from './returns'
import { isSalespersonsEnabled, resolveSalespersonIds } from '@/lib/salespersons'
import { CUSTOMER_ADDRESS_MAX } from '@/lib/customer-address'
import { cleanGstin, parseGstin } from '@/lib/gstin'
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

  // Section not on the form (accounting is off for the business), or the customer
  // was unticked: leave the saved balance alone, so it is there when it's back on.
  if (!isAccounting) return null

  if ((type !== 'debit' && type !== 'credit') || amount <= 0) {
    // "None" picked: clear any previous accounting opening balance
    const { error } = await supabase
      .from('party_opening_balances')
      .delete()
      .eq('tenant_id', tenantId)
      .eq('customer_id', customerId)
      .eq('ledger', 'accounting')
    return error ? error.message : null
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
 * A form without the accounting section (module off) changes none of these.
 */
async function accountingFieldsFrom(formData) {
  if (!formData.has('accounting_section')) return { fields: {} }

  const wantsAccounting = formData.get('is_accounting') === 'true'
  if (!wantsAccounting) {
    // Explicitly cleared so un-ticking the box on edit takes effect
    return { fields: { is_accounting: false } }
  }

  if (!(await hasModule(MODULES.ACCOUNTING))) {
    return { error: 'The accounting module is not enabled for your business' }
  }

  // GSTIN and city are the ones on the main part of the form: one box each, used
  // by challans, quotations and tax invoices alike. With no GSTIN, the party has
  // a PAN or is not registered at all.
  const gstin = cleanGstin(formData.get('gstin')) || null
  const pan = !gstin && formData.get('tax_id_type') === 'pan'
    ? String(formData.get('pan') || '').toUpperCase().trim() || null
    : null
  if (!gstin && !pan && formData.get('tax_id_type') === 'pan') return { error: 'Enter the PAN, or pick Not registered' }

  const fields = {
    is_accounting: true,
    firm_name: formData.get('firm_name')?.trim() || null,
    pan,
    address_line1: formData.get('address_line1')?.trim() || null,
    address_line2: formData.get('address_line2')?.trim() || null,
    state_code: formData.get('state_code') || null,
    pincode: formData.get('pincode')?.trim() || null,
  }
  fields.state = stateNameFromCode(fields.state_code)

  const invalid = validateAccountingParty({ ...fields, gstin, city: String(formData.get('city') || '') })
  if (invalid) return { error: invalid }

  return { fields }
}

// Salespersons feature: the customer's own salesperson(s), auto-filled wherever
// the customer is picked. Returns { salesperson_ids } to save, {} when the
// feature is off, or { error }.
async function customerSalespersonFields(supabase, tenantId, formData) {
  if (!(await isSalespersonsEnabled())) return {}
  try {
    const { ids } = await resolveSalespersonIds(supabase, tenantId, formData.getAll('salesperson_ids'))
    return { salesperson_ids: ids }
  } catch (e) {
    return { error: e.message }
  }
}

// Lightweight list of all customers — used by challan-create / challan-edit dropdowns.
// Address (Area, City, Station) from the customer form. Only fields the form
// actually has are returned, so a form without them never clears saved values;
// Station only when the form showed it (wholesale businesses).
function customerAddressFields(formData) {
  const mode = formData.get('address_field')
  if (!mode) return {}
  const clean = (k) => {
    const v = String(formData.get(k) ?? '').trim().replace(/\s+/g, ' ')
    return v ? v.slice(0, CUSTOMER_ADDRESS_MAX) : null
  }
  const out = { area: clean('area'), city: clean('city') }
  if (mode === 'with_station') out.station = clean('station')
  return out
}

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
  // Balances are part of the ledger
  const isManager = await can('customers.ledger')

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
      query = query.or(`name.ilike.%${cleaned}%,phone.ilike.%${cleaned}%,email.ilike.%${cleaned}%,area.ilike.%${cleaned}%,city.ilike.%${cleaned}%,station.ilike.%${cleaned}%`)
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
    const returned = parseFloat(c.total_returned) || 0
    return { ...c, total_billed: billed, total_paid: paid, total_returned: returned, total_pending: billed - returned - paid }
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
  const featureOff = await featureOffError('customers')
  if (featureOff) return { error: featureOff }
  const denied = await permissionError('customers.create')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const accounting = await accountingFieldsFrom(formData)
  if (accounting.error) return { error: accounting.error }

  const customerData = {
    tenant_id: tenantId,
    name: formData.get('name'),
    phone: formData.get('phone'),
    email: formData.get('email') || null,
    ...customerAddressFields(formData),
  }
  // GSTIN (optional): only when the form has the field, so other forms never clear it
  if (formData.has('gstin')) {
    const g = parseGstin(formData.get('gstin'))
    if (g.error) return { error: g.error }
    customerData.gstin = g.gstin
  }
  Object.assign(customerData, accounting.fields)
  const sp = await customerSalespersonFields(supabase, tenantId, formData)
  if (sp.error) return { error: sp.error }
  if (sp.salesperson_ids?.length) customerData.salesperson_ids = sp.salesperson_ids

  // The form carries the id its customer will get. A second click on Save sends
  // the same id, which the database refuses, so the customer is saved once.
  const formId = String(formData.get('new_customer_id') || '')
  const newId = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(formId) ? formId : null
  const insertCustomer = (row) => supabase.from('customers').insert([row]).select().single()

  let { data: customer, error } = await insertCustomer(newId ? { ...customerData, id: newId } : customerData)

  if (error?.code === '23505' && newId) {
    const { data: saved } = await supabase
      .from('customers')
      .select('name, phone')
      .eq('tenant_id', tenantId)
      .eq('id', newId)
      .maybeSingle()
    if (saved && saved.name === customerData.name && saved.phone === customerData.phone) {
      revalidatePath('/dashboard/customers')
      redirect('/dashboard/customers')
    }
    // Someone went back to an old copy of the form and typed another customer
    ;({ data: customer, error } = await insertCustomer(customerData))
  }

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

// The opening balance already recorded for a customer, or null:
// { type: 'debit' | 'credit', amount, date, challan_id?, challan_number? }.
// Only for people who may see balances.
export async function getCustomerOpeningBalance(customerId) {
  if (!(await can('customers.ledger'))) return { error: 'Not allowed' }
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  return findOpeningBalance(supabase, tenantId, customerId)
}

async function findOpeningBalance(supabase, tenantId, customerId) {
  const [debit, credit] = await Promise.all([
    supabase.from('challans').select('id, challan_number, date, total_amount')
      .eq('tenant_id', tenantId).eq('customer_id', customerId)
      .ilike('notes', 'Opening balance%').order('date').limit(1),
    supabase.from('payments').select('id, payment_date, amount')
      .eq('tenant_id', tenantId).eq('customer_id', customerId)
      .ilike('notes', 'Opening balance%').order('payment_date').limit(1),
  ])
  const error = debit.error || credit.error
  if (error) return { error: error.message }
  const c = debit.data[0]
  if (c) return { data: { type: 'debit', amount: c.total_amount, date: c.date, challan_id: c.id, challan_number: c.challan_number } }
  const p = credit.data[0]
  if (p) return { data: { type: 'credit', amount: p.amount, date: p.payment_date } }
  return { data: null }
}

// Update customer
export async function updateCustomer(id, formData) {
  const featureOff = await featureOffError('customers')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()

  const denied = await permissionError('customers.edit')
  if (denied) return { error: denied }

  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const accounting = await accountingFieldsFrom(formData)
  if (accounting.error) return { error: accounting.error }

  const customerData = {
    name: formData.get('name'),
    phone: formData.get('phone'),
    email: formData.get('email') || null,
    ...customerAddressFields(formData),
  }
  // GSTIN (optional): only when the form has the field, so other forms never clear it
  if (formData.has('gstin')) {
    const g = parseGstin(formData.get('gstin'))
    if (g.error) return { error: g.error }
    customerData.gstin = g.gstin
  }
  Object.assign(customerData, accounting.fields)
  const sp = await customerSalespersonFields(supabase, tenantId, formData)
  if (sp.error) return { error: sp.error }
  if (sp.salesperson_ids) customerData.salesperson_ids = sp.salesperson_ids

  // Opening balance added to an existing customer. Checked before anything is
  // saved: it changes what the customer owes, and there can be only one.
  const obType = formData.get('opening_balance_type')
  const addOpening = obType === 'debit' || obType === 'credit'
  const obAmount = Number(formData.get('opening_balance_amount'))
  const obDate = String(formData.get('opening_balance_date') || '')
  if (addOpening) {
    const obDenied = await permissionError('customers.payments')
    if (obDenied) return { error: obDenied }
    if (!Number.isFinite(obAmount) || obAmount <= 0) return { error: 'Enter the opening balance amount.' }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(obDate)) return { error: 'Choose the opening balance date.' }
    const existing = await findOpeningBalance(supabase, tenantId, id)
    if (existing.error) return { error: existing.error }
    if (existing.data) return { error: 'This customer already has an opening balance.' }
  }

  const { data: customer, error } = await supabase
    .from('customers')
    .update(customerData)
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .select('id, name, phone')
    .single()

  if (error) {
    return { error: error.message }
  }

  const accObError = await saveAccountingOpeningBalance(
    supabase, tenantId, id, formData, !!accounting.fields.is_accounting
  )
  if (accObError) {
    return { error: `Customer updated, but accounting opening balance failed: ${accObError}` }
  }

  if (addOpening) {
    const obError = await recordOpeningBalance(supabase, tenantId, customer, obType, obAmount, obDate)
    if (obError) return { error: `Customer updated, but the opening balance was not added: ${obError}` }
    revalidatePath(`/dashboard/customers/${id}/payments`)
    revalidatePath('/dashboard/challans')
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
  const featureOff = await featureOffError('customers')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()

  const denied = await permissionError('customers.delete')
  if (denied) return { error: denied }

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

// The customer for their accounting ledger. With `forPayment`, also their
// challans and operations balance, which the payment form shows.
export async function getAccountingCustomer(customerId, forPayment = false) {
  if (forPayment) return getCustomerWithPaymentDetails(customerId)
  const denied = await permissionError('accounting.ledger')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const { data, error } = await supabase
    .from('customers').select('*').eq('id', customerId).eq('tenant_id', tenantId).single()
  return error ? { error: error.message } : { customer: data }
}

// Get customer with payment details (manager only)
export async function getCustomerWithPaymentDetails(customerId, filters = {}) {
  const denied = await permissionError('customers.ledger')
  if (denied) return { error: denied }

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

  // Carry-forward: everything billed/paid before the period start becomes the
  // ledger's opening balance (positive = pending b/f, negative = credit b/f).
  let openingChallanQuery = null
  let openingPaymentQuery = null
  if (rangeStart) {
    openingChallanQuery = supabase
      .from('challans')
      .select('total_amount')
      .eq('customer_id', customerId)
      .eq('tenant_id', tenantId)
      .lt('date', rangeStart)
    if (filters.siteId) {
      openingChallanQuery = openingChallanQuery.eq('site_id', filters.siteId)
    }
    // Site ledgers need site linkage so pre-period payments are scoped the
    // same way getPaymentsByCustomer scopes in-period ones.
    openingPaymentQuery = supabase
      .from('payments')
      .select(filters.siteId ? 'amount, site_id, challan_ids, challan:challans!payments_challan_id_fkey(site_id)' : 'amount')
      .eq('customer_id', customerId)
      .eq('tenant_id', tenantId)
      .lt('payment_date', rangeStart)
  }

  const [challansResult, paymentsResult, allBilledResult, openingChallansResult, openingPaymentsResult, periodReturns, accountReturns, openingReturns] = await Promise.all([
    challanQuery,
    paymentQuery,
    allBilledQuery ?? Promise.resolve(null),
    openingChallanQuery ?? Promise.resolve(null),
    openingPaymentQuery ?? Promise.resolve(null),
    // Goods returns are credits on the ledger (scoped like challans)
    getReturnsForCustomer(customerId, { rangeStart, rangeEnd, siteId: filters.siteId || null }),
    filters.siteId ? getReturnsForCustomer(customerId, { rangeStart, rangeEnd }) : Promise.resolve(null),
    rangeStart ? getReturnsForCustomer(customerId, { before: rangeStart, siteId: filters.siteId || null }) : Promise.resolve([]),
  ])
  const sumReturns = (rows) => (rows || []).reduce((sum, r) => sum + (parseFloat(r.total_amount) || 0), 0)
  const totalReturned = sumReturns(periodReturns)
  const accountReturned = accountReturns ? sumReturns(accountReturns) : totalReturned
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

  let openingBalance = null
  if (rangeStart) {
    const openingBilled = (openingChallansResult?.data || []).reduce(
      (sum, c) => sum + (parseFloat(c.total_amount) || 0), 0)

    let prePayments = openingPaymentsResult?.data || []
    // The challan embed fails until the add_payment_reference.sql FKs are
    // applied — retry without it (mirrors getPaymentsByCustomer's fallback).
    if (openingPaymentsResult?.error) {
      const { data } = await supabase
        .from('payments')
        .select(filters.siteId ? 'amount, site_id, challan_ids' : 'amount')
        .eq('customer_id', customerId)
        .eq('tenant_id', tenantId)
        .lt('payment_date', rangeStart)
      prePayments = data || []
    }

    if (filters.siteId) {
      // Same site-linkage rules as getPaymentsByCustomer: payment recorded
      // against the site directly, or against any challan belonging to it.
      const refIds = [...new Set(prePayments.flatMap(p => p.challan_ids || []))]
      let siteByChallanId = new Map()
      if (refIds.length > 0) {
        const { data: refs } = await supabase
          .from('challans')
          .select('id, site_id')
          .eq('tenant_id', tenantId)
          .in('id', refIds)
        siteByChallanId = new Map((refs || []).map(c => [c.id, c.site_id]))
      }
      prePayments = prePayments.filter(p =>
        p.site_id === filters.siteId ||
        p.challan?.site_id === filters.siteId ||
        (p.challan_ids || []).some(cid => siteByChallanId.get(cid) === filters.siteId)
      )
    }

    const openingPaid = prePayments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0)
    openingBalance = openingBilled - sumReturns(openingReturns) - openingPaid
  }

  return {
    customer,
    challans: challans || [],
    total_billed: totalBilled,
    total_paid: totalPaid,
    returns: periodReturns || [],
    total_returned: totalReturned,
    total_pending: accountBilled - accountReturned - totalPaid,
    opening_balance: openingBalance,
    period_start: rangeStart,
    period_end: rangeEnd,
  }
}
