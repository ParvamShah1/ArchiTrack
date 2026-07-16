'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getUserRole } from './auth'

// Search customers by name, phone, or email
export async function searchCustomers(query) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq('tenant_id', tenantId)
    .or(`name.ilike.%${query}%,phone.ilike.%${query}%,email.ilike.%${query}%`)
    .order('name')
    .limit(10)

  if (error) {
    console.error('Error searching customers:', error)
    return []
  }

  return data
}

// Get all sites for a customer with laminate count
export async function getSitesByCustomer(customerId, sortOrder = 'desc') {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { data, error } = await supabase
    .from('sites')
    .select(`
      *,
      customer:customers(name, phone),
      laminate_entries(count)
    `)
    .eq('tenant_id', tenantId)
    .eq('customer_id', customerId)
    .order('created_at', { ascending: sortOrder === 'asc' })

  if (error) {
    console.error('Error fetching sites:', error)
    return []
  }

  return data
}

// Get single site with all details
export async function getSite(id) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { data, error } = await supabase
    .from('sites')
    .select(`
      *,
      customer:customers(id, name, phone, email),
      laminate_entries(*)
    `)
    .eq('tenant_id', tenantId)
    .eq('id', id)
    .single()

  if (error) {
    console.error('Error fetching site:', error)
    return null
  }

  return data
}

// Create new site
export async function createSite(customerId, formData) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const siteData = {
    tenant_id: tenantId,
    customer_id: customerId,
    address: formData.get('address'),
    flat_number: formData.get('flat_number'),
    salesperson: formData.get('salesperson')?.trim() || null,
  }

  const { data, error } = await supabase
    .from('sites')
    .insert([siteData])
    .select()
    .single()

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/sites')
  redirect(`/dashboard/sites/${data.id}`)
}

// Update site
export async function updateSite(id, formData) {
  const supabase = await createClient()

  const role = await getUserRole()
  if (role === 'viewer') return { error: 'Viewers cannot edit existing records' }

  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const siteData = {
    address: formData.get('address'),
    flat_number: formData.get('flat_number'),
    salesperson: formData.get('salesperson')?.trim() || null,
  }

  const { error } = await supabase
    .from('sites')
    .update(siteData)
    .eq('tenant_id', tenantId)
    .eq('id', id)

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/sites')
  redirect(`/dashboard/sites/${id}`)
}

// Delete site
export async function deleteSite(id) {
  const supabase = await createClient()

  const role = await getUserRole()
  if (role !== 'owner') return { error: 'Only owners can delete sites' }

  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { error } = await supabase
    .from('sites')
    .delete()
    .eq('tenant_id', tenantId)
    .eq('id', id)

  if (error) {
    return { error: error.message }
  }

  // Reclaim storage: remove all laminate photos under this site's folder.
  // Best-effort — a failed cleanup must not fail the delete.
  try {
    const { createServiceClient } = await import('@/lib/supabase/service')
    const service = createServiceClient()
    const folder = `${tenantId}/${id}`
    const { data: files } = await service.storage.from('laminate-photos').list(folder, { limit: 1000 })
    if (files?.length) {
      await service.storage.from('laminate-photos').remove(files.map(f => `${folder}/${f.name}`))
    }
  } catch (e) {
    console.error('Error cleaning laminate photos for site:', e)
  }

  revalidatePath('/dashboard/sites')
  return { success: true }
}
