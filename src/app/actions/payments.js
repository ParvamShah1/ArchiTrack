'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { getUserRole } from './auth'

// Helper function to verify owner role
async function verifyManagerRole() {
  const role = await getUserRole()
  if (role !== 'owner') {
    throw new Error('Unauthorized: Owner access required')
  }
}

// Record a payment for a customer
export async function recordPayment(customerId, amount, paymentDate, paymentMethod, notes = null) {
  await verifyManagerRole()

  const supabase = await createClient()
  const tenantId = await getTenantId()

  if (!amount || amount <= 0) {
    return { error: 'Invalid payment amount' }
  }

  try {
    const { data, error } = await supabase
      .from('payments')
      .insert([{
        tenant_id: tenantId,
        customer_id: customerId,
        amount: parseFloat(amount),
        payment_date: paymentDate,
        payment_method: paymentMethod,
        notes: notes
      }])
      .select()
      .single()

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
  await verifyManagerRole()

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected', data: [] }

  let query = supabase
    .from('payments')
    .select('*')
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

  const { data, error } = await query

  if (error) {
    console.error('Error fetching payments:', error)
    return { error: error.message, data: [] }
  }

  return { data: data || [] }
}

// Delete a payment
export async function deletePayment(paymentId) {
  await verifyManagerRole()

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
  await verifyManagerRole()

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
  await verifyManagerRole()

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
