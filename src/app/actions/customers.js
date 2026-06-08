'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getUserRole } from './auth'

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

  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq('id', id)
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

  const customerData = {
    tenant_id: tenantId,
    name: formData.get('name'),
    phone: formData.get('phone'),
    email: formData.get('email') || null,
  }

  const { data, error } = await supabase
    .from('customers')
    .insert([customerData])
    .select()
    .single()

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/customers')
  redirect('/dashboard/customers')
}

// Update customer
export async function updateCustomer(id, formData) {
  const supabase = await createClient()

  const role = await getUserRole()
  if (role === 'viewer') return { error: 'Viewers cannot edit existing records' }

  const customerData = {
    name: formData.get('name'),
    phone: formData.get('phone'),
    email: formData.get('email') || null,
  }

  const { error } = await supabase
    .from('customers')
    .update(customerData)
    .eq('id', id)

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/customers')
  redirect('/dashboard/customers')
}

// Delete customer - Manager only
export async function deleteCustomer(id) {
  const supabase = await createClient()

  const role = await getUserRole()

  if (role !== 'owner') {
    return { error: 'Unauthorized: Only owners can delete customers' }
  }

  const { error } = await supabase
    .from('customers')
    .delete()
    .eq('id', id)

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

  const { data: customer, error: customerError } = await supabase
    .from('customers')
    .select('*')
    .eq('id', customerId)
    .single()

  if (customerError) {
    return { error: customerError.message }
  }

  let challanQuery = supabase
    .from('challans')
    .select('*')
    .eq('customer_id', customerId)
    .order('date', { ascending: false })

  let paymentQuery = supabase
    .from('payments')
    .select('amount')
    .eq('customer_id', customerId)

  const filterType = filters.filter || 'all'

  if (filterType !== 'all') {
    const today = new Date()
    let startDate, endDate

    switch (filterType) {
      case 'last7days':
        startDate = new Date(today)
        startDate.setDate(today.getDate() - 7)
        challanQuery = challanQuery.gte('date', startDate.toISOString().split('T')[0])
        paymentQuery = paymentQuery.gte('payment_date', startDate.toISOString().split('T')[0])
        break

      case 'lastMonth':
        startDate = new Date(today.getFullYear(), today.getMonth() - 1, 1)
        endDate = new Date(today.getFullYear(), today.getMonth(), 0)
        challanQuery = challanQuery
          .gte('date', startDate.toISOString().split('T')[0])
          .lte('date', endDate.toISOString().split('T')[0])
        paymentQuery = paymentQuery
          .gte('payment_date', startDate.toISOString().split('T')[0])
          .lte('payment_date', endDate.toISOString().split('T')[0])
        break

      case 'thisMonth':
        startDate = new Date(today.getFullYear(), today.getMonth(), 1)
        challanQuery = challanQuery.gte('date', startDate.toISOString().split('T')[0])
        paymentQuery = paymentQuery.gte('payment_date', startDate.toISOString().split('T')[0])
        break

      case 'year':
        if (filters.year) {
          startDate = new Date(filters.year, 0, 1)
          endDate = new Date(filters.year, 11, 31)
          challanQuery = challanQuery
            .gte('date', startDate.toISOString().split('T')[0])
            .lte('date', endDate.toISOString().split('T')[0])
          paymentQuery = paymentQuery
            .gte('payment_date', startDate.toISOString().split('T')[0])
            .lte('payment_date', endDate.toISOString().split('T')[0])
        }
        break

      case 'custom':
        if (filters.startDate) {
          challanQuery = challanQuery.gte('date', filters.startDate)
          paymentQuery = paymentQuery.gte('payment_date', filters.startDate)
        }
        if (filters.endDate) {
          challanQuery = challanQuery.lte('date', filters.endDate)
          paymentQuery = paymentQuery.lte('payment_date', filters.endDate)
        }
        break
    }
  }

  const [challansResult, paymentsResult] = await Promise.all([challanQuery, paymentQuery])
  const { data: challans, error: challansError } = challansResult
  const { data: payments } = paymentsResult

  if (challansError) {
    return { error: challansError.message }
  }

  const totalBilled = challans?.reduce((sum, challan) =>
    sum + (parseFloat(challan.total_amount) || 0), 0) || 0

  const totalPaid = payments?.reduce((sum, payment) =>
    sum + (parseFloat(payment.amount) || 0), 0) || 0

  return {
    customer,
    challans: challans || [],
    total_billed: totalBilled,
    total_paid: totalPaid,
    total_pending: totalBilled - totalPaid
  }
}
