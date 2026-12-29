'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { featureOffError } from '@/lib/feature-guard'
import { revalidatePath } from 'next/cache'
import { permissionError } from '@/lib/permission-guard'

const CREDITORS_PAGE_SIZE = 50

export async function getCreditors() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('creditors')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('name')

  if (error) {
    console.error('Error fetching creditors:', error)
    return []
  }
  return data
}

export async function getCreditorsPage({ page = 1, search = '', pageSize = CREDITORS_PAGE_SIZE } = {}) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * pageSize
  const to = from + pageSize - 1

  let query = supabase
    .from('creditors')
    .select('*', { count: 'estimated' })
    .eq('tenant_id', tenantId)

  if (search) {
    const cleaned = search.replace(/[%_,()]/g, '').trim()
    if (cleaned) query = query.ilike('name', `%${cleaned}%`)
  }

  const { data, count, error } = await query.order('name').range(from, to)
  if (error) {
    console.error('Error fetching creditors page:', error)
    return { data: [], count: 0, page: safePage, pageSize }
  }
  return { data: data || [], count: count || 0, page: safePage, pageSize }
}

export async function getCreditor(id) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('creditors')
    .select('*')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .single()

  if (error) {
    console.error('Error fetching creditor:', error)
    return null
  }
  return data
}

export async function createCreditor(formData) {
  const featureOff = await featureOffError('creditors')
  if (featureOff) return { error: featureOff }
  const denied = await permissionError('creditors.create')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const name = (formData.get('name') || '').trim()
  if (!name) return { error: 'Name is required' }

  const { error } = await supabase
    .from('creditors')
    .insert([{
      tenant_id: tenantId,
      name,
      phone: formData.get('phone') || null,
      gstin: (formData.get('gstin') || '').trim() || null,
    }])

  if (error) return { error: error.message }
  revalidatePath('/dashboard/creditors')
  revalidatePath('/dashboard/code-to-code')
  return { success: true }
}

export async function updateCreditor(id, formData) {
  const featureOff = await featureOffError('creditors')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const denied = await permissionError('creditors.edit')
  if (denied) return { error: denied }

  const name = (formData.get('name') || '').trim()
  if (!name) return { error: 'Name is required' }

  const { error } = await supabase
    .from('creditors')
    .update({
      name,
      phone: formData.get('phone') || null,
      gstin: (formData.get('gstin') || '').trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }
  revalidatePath('/dashboard/creditors')
  revalidatePath(`/dashboard/creditors/${id}`)
  revalidatePath('/dashboard/code-to-code')
  return { success: true }
}

export async function deleteCreditor(id) {
  const featureOff = await featureOffError('creditors')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const denied = await permissionError('creditors.delete')
  if (denied) return { error: denied }

  const { error } = await supabase
    .from('creditors')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }
  revalidatePath('/dashboard/creditors')
  revalidatePath('/dashboard/code-to-code')
  return { success: true }
}

// ── Creditor products (name + rate) ──

export async function getCreditorProducts(creditorId) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('creditor_products')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('creditor_id', creditorId)
    .order('name')

  if (error) {
    console.error('Error fetching creditor products:', error)
    return []
  }
  return data
}

export async function createCreditorProduct(creditorId, formData) {
  const featureOff = await featureOffError('creditors')
  if (featureOff) return { error: featureOff }
  const denied = await permissionError('creditors.create')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const name = (formData.get('name') || '').trim()
  const rateStr = formData.get('rate')
  if (!name) return { error: 'Product name is required' }
  const rate = parseFloat(rateStr)
  if (Number.isNaN(rate) || rate < 0) return { error: 'Enter a valid rate' }

  const { error } = await supabase
    .from('creditor_products')
    .insert([{ tenant_id: tenantId, creditor_id: creditorId, name, rate }])

  if (error) return { error: error.message }
  revalidatePath(`/dashboard/creditors/${creditorId}`)
  return { success: true }
}

export async function updateCreditorProduct(id, formData) {
  const featureOff = await featureOffError('creditors')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const denied = await permissionError('creditors.edit')
  if (denied) return { error: denied }

  const name = (formData.get('name') || '').trim()
  const rate = parseFloat(formData.get('rate'))
  if (!name) return { error: 'Product name is required' }
  if (Number.isNaN(rate) || rate < 0) return { error: 'Enter a valid rate' }

  const { data, error } = await supabase
    .from('creditor_products')
    .update({ name, rate, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .select('creditor_id')
    .single()

  if (error) return { error: error.message }
  if (data?.creditor_id) revalidatePath(`/dashboard/creditors/${data.creditor_id}`)
  return { success: true }
}

export async function deleteCreditorProduct(id) {
  const featureOff = await featureOffError('creditors')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const denied = await permissionError('creditors.delete')
  if (denied) return { error: denied }

  const { data, error } = await supabase
    .from('creditor_products')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .select('creditor_id')
    .single()

  if (error) return { error: error.message }
  if (data?.creditor_id) revalidatePath(`/dashboard/creditors/${data.creditor_id}`)
  return { success: true }
}
