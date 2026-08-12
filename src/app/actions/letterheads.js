'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { getUserRole } from './auth'

// Alternate print headers for tenants trading under more than one shop name.
// Only owners manage them; every tenant can read their own.
export async function getLetterheads() {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return []

  const { data, error } = await supabase
    .from('tenant_letterheads')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: true })

  if (error) {
    console.error('Error fetching letterheads:', error)
    return []
  }
  return data || []
}

function parseLetterhead(formData) {
  const label = formData.get('label')?.trim()
  const business_name = formData.get('business_name')?.trim()
  if (!label) return { error: 'Give this header a short label for the dropdown' }
  if (!business_name) return { error: 'Business name is required' }

  return {
    values: {
      label,
      business_name,
      address: formData.get('address')?.trim() || null,
      phone: formData.get('phone')?.trim() || null,
      gstin: formData.get('gstin')?.toUpperCase().trim() || null,
      show_logo: formData.get('show_logo') === 'true',
      is_default: formData.get('is_default') === 'true',
    },
  }
}

export async function addLetterhead(formData) {
  const role = await getUserRole()
  if (role !== 'owner') return { error: 'Only owners can manage challan headers' }

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const parsed = parseLetterhead(formData)
  if (parsed.error) return { error: parsed.error }

  if (parsed.values.is_default) {
    await supabase.from('tenant_letterheads').update({ is_default: false }).eq('tenant_id', tenantId)
  }

  const { error } = await supabase
    .from('tenant_letterheads')
    .insert([{ tenant_id: tenantId, ...parsed.values }])

  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  return { success: true }
}

export async function updateLetterhead(id, formData) {
  const role = await getUserRole()
  if (role !== 'owner') return { error: 'Only owners can manage challan headers' }

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const parsed = parseLetterhead(formData)
  if (parsed.error) return { error: parsed.error }

  if (parsed.values.is_default) {
    await supabase.from('tenant_letterheads').update({ is_default: false }).eq('tenant_id', tenantId)
  }

  const { error } = await supabase
    .from('tenant_letterheads')
    .update({ ...parsed.values, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  return { success: true }
}

export async function deleteLetterhead(id) {
  const role = await getUserRole()
  if (role !== 'owner') return { error: 'Only owners can manage challan headers' }

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  // Challans keep printing under the tenant's own details (FK is ON DELETE SET NULL)
  const { error } = await supabase
    .from('tenant_letterheads')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  return { success: true }
}
