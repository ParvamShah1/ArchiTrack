'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { getUserRole } from './auth'

// Get all laminate entries for a site
export async function getLaminatesBySite(siteId) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { data, error } = await supabase
    .from('laminate_entries')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('site_id', siteId)
    .order('date', { ascending: false })

  if (error) {
    console.error('Error fetching laminates:', error)
    return []
  }

  return data
}

// Create laminate entry
export async function createLaminate(siteId, formData) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const laminateData = {
    tenant_id: tenantId,
    site_id: siteId,
    room: formData.get('room'),
    model_name: formData.get('model_name'),
    description: formData.get('description'),
    notes: formData.get('notes') || null,
    date: formData.get('date'),
    rate: parseFloat(formData.get('rate')) || null,
  }

  let { error } = await supabase
    .from('laminate_entries')
    .insert([laminateData])

  // Fallback until the add_laminate_rate.sql migration is applied
  if (error && error.message.includes("'rate'")) {
    const { rate, ...withoutRate } = laminateData
    ;({ error } = await supabase.from('laminate_entries').insert([withoutRate]))
  }

  if (error) {
    return { error: error.message }
  }

  revalidatePath(`/dashboard/sites/${siteId}`)
  return { success: true }
}

// Update laminate entry
export async function updateLaminate(id, siteId, formData) {
  const supabase = await createClient()

  const role = await getUserRole()
  if (role === 'viewer') return { error: 'Viewers cannot edit existing records' }

  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const laminateData = {
    room: formData.get('room'),
    model_name: formData.get('model_name'),
    description: formData.get('description'),
    notes: formData.get('notes') || null,
    date: formData.get('date'),
    rate: parseFloat(formData.get('rate')) || null,
  }

  let { error } = await supabase
    .from('laminate_entries')
    .update(laminateData)
    .eq('tenant_id', tenantId)
    .eq('id', id)

  // Fallback until the add_laminate_rate.sql migration is applied
  if (error && error.message.includes("'rate'")) {
    const { rate, ...withoutRate } = laminateData
    ;({ error } = await supabase
      .from('laminate_entries')
      .update(withoutRate)
      .eq('tenant_id', tenantId)
      .eq('id', id))
  }

  if (error) {
    return { error: error.message }
  }

  revalidatePath(`/dashboard/sites/${siteId}`)
  return { success: true }
}

// Delete laminate entry
export async function deleteLaminate(id, siteId) {
  const supabase = await createClient()

  const role = await getUserRole()
  if (role !== 'owner') return { error: 'Only owners can delete laminate entries' }

  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { error } = await supabase
    .from('laminate_entries')
    .delete()
    .eq('tenant_id', tenantId)
    .eq('id', id)

  if (error) {
    return { error: error.message }
  }

  revalidatePath(`/dashboard/sites/${siteId}`)
  return { success: true }
}
