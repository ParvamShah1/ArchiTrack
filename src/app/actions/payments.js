'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { featureOffError } from '@/lib/feature-guard'
import { revalidatePath } from 'next/cache'
import { permissionError } from '@/lib/permission-guard'

// Helper function to verify owner role
async function verifyAccess(key = 'customers.ledger') {
  const denied = await permissionError(key)
  if (denied) throw new Error(denied)
}

// Record a payment for a customer. `reference` links the payment to a
// specific challan or site; both empty = on account (unchanged behavior).
export async function recordPayment(customerId, amount, paymentDate, paymentMethod, notes = null, reference = {}) {
  const featureOff = await featureOffError('customers')
  if (featureOff) return { error: featureOff }
  await verifyAccess('customers.payments')

  const supabase = await createClient()
  const tenantId = await getTenantId()

  if (!amount || amount <= 0) {
    return { error: 'Invalid payment amount' }
  }

  try {
    const challanIds = (reference?.challanIds || (reference?.challanId ? [reference.challanId] : []))
      .filter(Boolean)
    const paymentData = {
      tenant_id: tenantId,
      customer_id: customerId,
      amount: parseFloat(amount),
      payment_date: paymentDate,
      payment_method: paymentMethod,
      notes: notes,
      challan_id: challanIds[0] || null,
      challan_ids: challanIds.length > 0 ? challanIds : null,
      site_id: reference?.siteId || null,
    }

    let { data, error } = await supabase
      .from('payments')
      .insert([paymentData])
      .select()
      .single()

    // Fallback until the add_payment_reference.sql migration is applied
    if (error && (error.message.includes("'challan_id'") || error.message.includes("'site_id'") || error.message.includes("'challan_ids'"))) {
      const { challan_id, challan_ids, site_id, ...withoutRef } = paymentData
      ;({ data, error } = await supabase.from('payments').insert([withoutRef]).select().single())
    }

    if (error) {
      return { error: error.message }
    }

    revalidatePath('/dashboard/customers')
    revalidatePath(`/dashboard/customers/${customerId}/payments`)
    return { success: true, data }
  } catch (error) {
    return { error: error.message }
  }
}

// Get payments for a customer with optional filters
export async function getPaymentsByCustomer(customerId, filters = {}) {
  await verifyAccess()

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected', data: [] }

  // Embedded challan/site give the reference labels for the history view.
  // The challan link is named: challans.linked_payment_id is a second link
  // between the two tables, and an unnamed embed is rejected as ambiguous.
  // Falls back to a plain select until the add_payment_reference.sql
  // migration (which creates the FKs the embeds rely on) is applied.
  function buildQuery(selectClause) {
    let query = supabase
      .from('payments')
      .select(selectClause)
      .eq('customer_id', customerId)
      .eq('tenant_id', tenantId)
      .order('payment_date', { ascending: false })

    const filterType = filters.filter || 'all'

    if (filterType !== 'all') {
      const today = new Date()
      let startDate, endDate

      switch (filterType) {
        case 'last7days':
          startDate = new Date(today)
          startDate.setDate(today.getDate() - 7)
          query = query.gte('payment_date', startDate.toISOString().split('T')[0])
          break

        case 'lastMonth':
          startDate = new Date(today.getFullYear(), today.getMonth() - 1, 1)
          endDate = new Date(today.getFullYear(), today.getMonth(), 0)
          query = query
            .gte('payment_date', startDate.toISOString().split('T')[0])
            .lte('payment_date', endDate.toISOString().split('T')[0])
          break

        case 'thisMonth':
          startDate = new Date(today.getFullYear(), today.getMonth(), 1)
          query = query.gte('payment_date', startDate.toISOString().split('T')[0])
          break

        case 'year':
          if (filters.year) {
            startDate = new Date(filters.year, 0, 1)
            endDate = new Date(filters.year, 11, 31)
            query = query
              .gte('payment_date', startDate.toISOString().split('T')[0])
              .lte('payment_date', endDate.toISOString().split('T')[0])
          }
          break

        case 'custom':
          if (filters.startDate) {
            query = query.gte('payment_date', filters.startDate)
          }
          if (filters.endDate) {
            query = query.lte('payment_date', filters.endDate)
          }
          break
      }
    }

    return query
  }

  let { data, error } = await buildQuery('*, challan:challans!payments_challan_id_fkey(challan_number, site_id), site:sites(address, flat_number)')

  if (error) {
    ;({ data, error } = await buildQuery('*'))
  }

  if (error) {
    console.error('Error fetching payments:', error)
    return { error: error.message, data: [] }
  }

  let payments = data || []

  // Resolve multi-challan references (challan_ids uuid[]) to numbers + sites
  // in one query, attached as payment.challans_ref.
  const allRefIds = [...new Set(payments.flatMap(p => p.challan_ids || []))]
  if (allRefIds.length > 0) {
    const { data: refChallans } = await supabase
      .from('challans')
      .select('id, challan_number, site_id')
      .eq('tenant_id', tenantId)
      .in('id', allRefIds)
    const byId = new Map((refChallans || []).map(c => [c.id, c]))
    payments = payments.map(p => ({
      ...p,
      challans_ref: (p.challan_ids || []).map(id => byId.get(id)).filter(Boolean),
    }))
  }

  // Site filter: keep payments recorded against this site directly, or
  // against any challan that belongs to it. (On-account payments have no
  // site linkage, so they drop out of a site-filtered view.)
  if (filters.siteId) {
    payments = payments.filter(p =>
      p.site_id === filters.siteId ||
      p.challan?.site_id === filters.siteId ||
      (p.challans_ref || []).some(c => c.site_id === filters.siteId)
    )
  }

  return { data: payments }
}

// Delete a payment
export async function deletePayment(paymentId) {
  const featureOff = await featureOffError('customers')
  if (featureOff) return { error: featureOff }
  await verifyAccess('customers.payments_delete')

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { data: payment } = await supabase
    .from('payments')
    .select('customer_id')
    .eq('id', paymentId)
    .eq('tenant_id', tenantId)
    .single()

  const { error } = await supabase
    .from('payments')
    .delete()
    .eq('id', paymentId)
    .eq('tenant_id', tenantId)

  if (error) {
    return { error: error.message }
  }

  if (payment) {
    revalidatePath('/dashboard/customers')
    revalidatePath(`/dashboard/customers/${payment.customer_id}/payments`)
  }

  return { success: true }
}

// Get customer balance (total billed, total paid, total pending)
export async function getCustomerBalance(customerId) {
  await verifyAccess()

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { data: challans, error: challansError } = await supabase
    .from('challans')
    .select('total_amount')
    .eq('customer_id', customerId)
    .eq('tenant_id', tenantId)

  if (challansError) {
    return { error: challansError.message }
  }

  const totalBilled = challans?.reduce((sum, challan) => sum + (parseFloat(challan.total_amount) || 0), 0) || 0

  const { data: payments, error: paymentsError } = await supabase
    .from('payments')
    .select('amount')
    .eq('customer_id', customerId)
    .eq('tenant_id', tenantId)

  if (paymentsError) {
    return { error: paymentsError.message }
  }

  const totalPaid = payments?.reduce((sum, payment) => sum + (parseFloat(payment.amount) || 0), 0) || 0

  return {
    total_billed: totalBilled,
    total_paid: totalPaid,
    total_pending: totalBilled - totalPaid
  }
}

// Get available years for year filter
export async function getPaymentYears(customerId) {
  await verifyAccess()

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected', data: [] }

  const { data, error } = await supabase
    .from('payments')
    .select('payment_date')
    .eq('customer_id', customerId)
    .eq('tenant_id', tenantId)
    .order('payment_date', { ascending: false })

  if (error) {
    return { data: [] }
  }

  const years = [...new Set(data.map(p => new Date(p.payment_date).getFullYear()))]
  return { data: years.sort((a, b) => b - a) }
}

const ALL_PAYMENTS_PAGE_SIZE = 50
// The period total is added up from the amounts, read in blocks of this size
const TOTAL_BLOCK = 1000
const TOTAL_MAX_BLOCKS = 50

// Same periods as the customer ledger (getPaymentsByCustomer), as a date range.
function paymentPeriodRange(filters = {}) {
  const day = (d) => d.toISOString().split('T')[0]
  const today = new Date()
  switch (filters.filter || 'all') {
    case 'last7days': {
      const start = new Date(today)
      start.setDate(today.getDate() - 7)
      return { from: day(start), to: null }
    }
    case 'thisMonth':
      return { from: day(new Date(today.getFullYear(), today.getMonth(), 1)), to: null }
    case 'lastMonth':
      return {
        from: day(new Date(today.getFullYear(), today.getMonth() - 1, 1)),
        to: day(new Date(today.getFullYear(), today.getMonth(), 0)),
      }
    case 'year': {
      const y = parseInt(filters.year, 10) || today.getFullYear()
      return { from: day(new Date(y, 0, 1)), to: day(new Date(y, 11, 31)) }
    }
    case 'custom': {
      const ok = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)
      return { from: ok(filters.startDate), to: ok(filters.endDate) }
    }
    default:
      return { from: null, to: null }
  }
}

// All money received from customers, newest first: one page of rows plus the
// total for the chosen period. Read-only. Needs the ledger permission.
export async function getAllPayments(filters = {}) {
  const featureOff = await featureOffError('customers')
  if (featureOff) return { error: featureOff, data: [], count: 0, total: 0, pageSize: ALL_PAYMENTS_PAGE_SIZE }
  await verifyAccess()

  const supabase = await createClient()
  const tenantId = await getTenantId()
  const pageSize = ALL_PAYMENTS_PAGE_SIZE
  if (!tenantId) return { error: 'No tenant selected', data: [], count: 0, total: 0, pageSize }

  const page = Math.max(1, parseInt(filters.page, 10) || 1)
  const { from, to } = paymentPeriodRange(filters)
  const inPeriod = (query) => {
    if (from) query = query.gte('payment_date', from)
    if (to) query = query.lte('payment_date', to)
    return query
  }

  const rowsQuery = (selectClause) => inPeriod(
    supabase
      .from('payments')
      .select(selectClause, { count: 'exact' })
      .eq('tenant_id', tenantId)
  )
    .order('payment_date', { ascending: false })
    .order('id', { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1)

  let { data, count, error } = await rowsQuery('id, amount, payment_date, payment_method, customer_id, challan_id, challan_ids, site_id')
  // Older databases without the payment-reference columns
  if (error) {
    ;({ data, count, error } = await rowsQuery('id, amount, payment_date, payment_method, customer_id'))
  }
  if (error) {
    console.error('Error fetching payments:', error)
    return { error: error.message, data: [], count: 0, total: 0, pageSize }
  }

  const rows = data || []

  // Names and challan numbers for this page only
  const customerIds = [...new Set(rows.map(p => p.customer_id).filter(Boolean))]
  const challanIds = [...new Set(rows.flatMap(p => (p.challan_ids?.length ? p.challan_ids : [p.challan_id])).filter(Boolean))]
  const [customersRes, challansRes] = await Promise.all([
    customerIds.length
      ? supabase.from('customers').select('id, name').eq('tenant_id', tenantId).in('id', customerIds)
      : { data: [] },
    challanIds.length
      ? supabase.from('challans').select('id, challan_number').eq('tenant_id', tenantId).in('id', challanIds)
      : { data: [] },
  ])
  const customerName = new Map((customersRes.data || []).map(c => [c.id, c.name]))
  const challanNumber = new Map((challansRes.data || []).map(c => [c.id, c.challan_number]))

  const payments = rows.map(p => ({
    id: p.id,
    amount: parseFloat(p.amount) || 0,
    payment_date: p.payment_date,
    payment_method: p.payment_method,
    customer_id: p.customer_id,
    customer_name: customerName.get(p.customer_id) || '',
    challan_numbers: (p.challan_ids?.length ? p.challan_ids : [p.challan_id])
      .map(id => challanNumber.get(id))
      .filter(n => n != null),
    against_site: !!p.site_id,
  }))

  // Total received in the period
  let total = 0
  let totalComplete = false
  for (let block = 0; block < TOTAL_MAX_BLOCKS; block++) {
    const { data: amounts, error: amountsError } = await inPeriod(
      supabase.from('payments').select('amount').eq('tenant_id', tenantId)
    )
      .order('id', { ascending: true })
      .range(block * TOTAL_BLOCK, (block + 1) * TOTAL_BLOCK - 1)
    if (amountsError) break
    total += (amounts || []).reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0)
    if (!amounts || amounts.length < TOTAL_BLOCK) {
      totalComplete = true
      break
    }
  }

  return { data: payments, count: count || 0, total, totalComplete, page, pageSize }
}
