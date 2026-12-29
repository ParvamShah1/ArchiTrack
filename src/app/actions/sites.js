'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { featureOffError } from '@/lib/feature-guard'
import { salespersonFieldsFromForm, attachSalespersonNames } from '@/lib/salespersons'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { permissionError } from '@/lib/permission-guard'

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

  // Linked salespersons show with their current names from the list
  return attachSalespersonNames(supabase, tenantId, data)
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

  return attachSalespersonNames(supabase, tenantId, data)
}

// Create new site
export async function createSite(customerId, formData) {
  const featureOff = await featureOffError('sites')
  if (featureOff) return { error: featureOff }
  const denied = await permissionError('sites.create')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  // Salesperson: picked from the list when the feature is on, else typed text
  let salespersonFields
  try {
    salespersonFields = await salespersonFieldsFromForm(supabase, tenantId, formData)
  } catch (err) {
    return { error: err.message }
  }

  const siteData = {
    tenant_id: tenantId,
    customer_id: customerId,
    address: formData.get('address'),
    flat_number: formData.get('flat_number'),
    ...salespersonFields,
    owner_name: formData.get('owner_name')?.trim() || null,
    owner_phone: formData.get('owner_phone')?.trim() || null,
    additional_details: formData.get('additional_details')?.trim() || null,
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
  const featureOff = await featureOffError('sites')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()

  const denied = await permissionError('sites.edit')
  if (denied) return { error: denied }

  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  // Salesperson: picked from the list when the feature is on, else typed text
  let salespersonFields
  try {
    salespersonFields = await salespersonFieldsFromForm(supabase, tenantId, formData)
  } catch (err) {
    return { error: err.message }
  }

  const siteData = {
    address: formData.get('address'),
    flat_number: formData.get('flat_number'),
    ...salespersonFields,
    owner_name: formData.get('owner_name')?.trim() || null,
    owner_phone: formData.get('owner_phone')?.trim() || null,
    additional_details: formData.get('additional_details')?.trim() || null,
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

// Customers ordered by most recent site activity (site added, or laminate
// entry added to one of their sites) — powers the sites landing page list.
export async function getRecentSiteCustomers(limit = 15) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return []

  const [{ data: sites }, { data: laminates }] = await Promise.all([
    supabase
      .from('sites')
      .select('id, address, flat_number, created_at, customer:customers(id, name, phone, email)')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .limit(300),
    supabase
      .from('laminate_entries')
      .select('site_id, created_at')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .limit(500),
  ])

  if (!sites?.length) return []

  // Latest laminate timestamp per site
  const lamBySite = new Map()
  for (const l of laminates || []) {
    if (!lamBySite.has(l.site_id)) lamBySite.set(l.site_id, l.created_at)
  }

  // Group by customer, keeping the most recent activity + that site
  const byCustomer = new Map()
  for (const site of sites) {
    if (!site.customer) continue
    const activity = [site.created_at, lamBySite.get(site.id)].filter(Boolean).sort().pop()
    const existing = byCustomer.get(site.customer.id)
    if (!existing || activity > existing.lastActivity) {
      byCustomer.set(site.customer.id, {
        customer: site.customer,
        latestSite: { address: site.address, flat_number: site.flat_number },
        lastActivity: activity,
      })
    }
  }

  return [...byCustomer.values()]
    .sort((a, b) => (a.lastActivity < b.lastActivity ? 1 : -1))
    .slice(0, limit)
}

// Delete site
export async function deleteSite(id) {
  const featureOff = await featureOffError('sites')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()

  const denied = await permissionError('sites.delete')
  if (denied) return { error: denied }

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
