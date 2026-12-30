'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { featureOffError } from '@/lib/feature-guard'
import { revalidatePath } from 'next/cache'
import { permissionError } from '@/lib/permission-guard'
import { loadPurchaseReturns } from '@/lib/purchase-returns'

async function verifyAccess(key = 'creditors.ledger') {
  const denied = await permissionError(key)
  if (denied) throw new Error(denied)
}

export async function recordCreditorPayment(creditorId, amount, paymentDate, paymentMethod, notes = null) {
  const featureOff = await featureOffError('creditors')
  if (featureOff) return { error: featureOff }
  await verifyAccess('creditors.payments')

  const supabase = await createClient()
  const tenantId = await getTenantId()

  if (!amount || amount <= 0) {
    return { error: 'Invalid payment amount' }
  }

  const { data, error } = await supabase
    .from('creditor_payments')
    .insert([{
      tenant_id: tenantId,
      creditor_id: creditorId,
      amount: parseFloat(amount),
      payment_date: paymentDate,
      payment_method: paymentMethod,
      notes,
    }])
    .select()
    .single()

  if (error) return { error: error.message }

  revalidatePath('/dashboard/creditors')
  revalidatePath(`/dashboard/creditors/${creditorId}/payments`)
  return { success: true, data }
}

export async function getCreditorPayments(creditorId, filters = {}) {
  await verifyAccess()

  const supabase = await createClient()
  const tenantId = await getTenantId()

  let query = supabase
    .from('creditor_payments')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('creditor_id', creditorId)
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
        if (filters.startDate) query = query.gte('payment_date', filters.startDate)
        if (filters.endDate) query = query.lte('payment_date', filters.endDate)
        break
    }
  }

  const { data, error } = await query

  if (error) {
    console.error('Error fetching creditor payments:', error)
    return { error: error.message, data: [] }
  }
  return { data: data || [] }
}

export async function deleteCreditorPayment(paymentId) {
  const featureOff = await featureOffError('creditors')
  if (featureOff) return { error: featureOff }
  await verifyAccess('creditors.payments_delete')

  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data: payment } = await supabase
    .from('creditor_payments')
    .select('creditor_id')
    .eq('id', paymentId)
    .eq('tenant_id', tenantId)
    .single()

  const { error } = await supabase
    .from('creditor_payments')
    .delete()
    .eq('id', paymentId)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }

  if (payment) {
    revalidatePath('/dashboard/creditors')
    revalidatePath(`/dashboard/creditors/${payment.creditor_id}/payments`)
  }
  return { success: true }
}

export async function getCreditorBalance(creditorId) {
  await verifyAccess()

  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data: purchases, error: purErr } = await supabase
    .from('purchases')
    .select('total_amount')
    .eq('tenant_id', tenantId)
    .eq('creditor_id', creditorId)
    .is('purchase_bill_id', null) // on a GST bill = counted in accounting

  if (purErr) return { error: purErr.message }

  const total_purchased = purchases?.reduce((s, p) => s + (parseFloat(p.total_amount) || 0), 0) || 0

  const { data: payments, error: payErr } = await supabase
    .from('creditor_payments')
    .select('amount')
    .eq('tenant_id', tenantId)
    .eq('creditor_id', creditorId)

  if (payErr) return { error: payErr.message }

  const total_paid = payments?.reduce((s, p) => s + (parseFloat(p.amount) || 0), 0) || 0

  // Goods sent back, except from purchases on a GST bill
  const returns = await loadPurchaseReturns(supabase, tenantId, { creditorId })
  if (returns.error) return { error: returns.error }
  const total_returned = returns.data.reduce((s, r) => s + (Number(r.total_amount) || 0), 0)

  return {
    returns: returns.data,
    total_purchased,
    total_returned,
    total_paid,
    // In whole paise, so a settled account is exactly zero
    total_pending: Math.round((total_purchased - total_returned - total_paid) * 100) / 100,
  }
}

export async function getCreditorWithPaymentDetails(creditorId, filters = {}) {
  await verifyAccess()

  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data: creditor, error: cErr } = await supabase
    .from('creditors')
    .select('*')
    .eq('id', creditorId)
    .eq('tenant_id', tenantId)
    .single()

  if (cErr) return { error: cErr.message }

  let purchaseQuery = supabase
    .from('purchases')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('creditor_id', creditorId)
    .is('purchase_bill_id', null)
    .order('date', { ascending: false })

  const filterType = filters.filter || 'all'
  if (filterType !== 'all') {
    const today = new Date()
    let startDate, endDate
    switch (filterType) {
      case 'last7days':
        startDate = new Date(today)
        startDate.setDate(today.getDate() - 7)
        purchaseQuery = purchaseQuery.gte('date', startDate.toISOString().split('T')[0])
        break
      case 'lastMonth':
        startDate = new Date(today.getFullYear(), today.getMonth() - 1, 1)
        endDate = new Date(today.getFullYear(), today.getMonth(), 0)
        purchaseQuery = purchaseQuery
          .gte('date', startDate.toISOString().split('T')[0])
          .lte('date', endDate.toISOString().split('T')[0])
        break
      case 'thisMonth':
        startDate = new Date(today.getFullYear(), today.getMonth(), 1)
        purchaseQuery = purchaseQuery.gte('date', startDate.toISOString().split('T')[0])
        break
      case 'year':
        if (filters.year) {
          startDate = new Date(filters.year, 0, 1)
          endDate = new Date(filters.year, 11, 31)
          purchaseQuery = purchaseQuery
            .gte('date', startDate.toISOString().split('T')[0])
            .lte('date', endDate.toISOString().split('T')[0])
        }
        break
      case 'custom':
        if (filters.startDate) purchaseQuery = purchaseQuery.gte('date', filters.startDate)
        if (filters.endDate) purchaseQuery = purchaseQuery.lte('date', filters.endDate)
        break
    }
  }

  const { data: purchases } = await purchaseQuery

  const balance = await getCreditorBalance(creditorId)
  if (balance.error) return { error: balance.error }

  return {
    creditor,
    purchases: purchases || [],
    returns: balance.returns,
    total_returned: balance.total_returned,
    total_purchased: balance.total_purchased || 0,
    total_paid: balance.total_paid || 0,
    total_pending: balance.total_pending || 0,
  }
}
