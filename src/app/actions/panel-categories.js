'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { featureOffError } from '@/lib/feature-guard'
import { revalidatePath } from 'next/cache'

export async function getPanelCategories() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('panel_categories')
    .select('*, panels(count)')
    .eq('tenant_id', tenantId)
    .order('sort_order')
    .order('name')

  if (error) {
    console.error('Error fetching panel categories:', error)
    return []
  }

  return data
}

export async function createPanelCategory(formData) {
  const featureOff = await featureOffError('code_to_code')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  if (!tenantId) return { error: 'No tenant selected' }

  const name = formData.get('name')?.trim()
  if (!name) return { error: 'Name is required' }

  // Append to the end of the existing list
  const { data: existing } = await supabase
    .from('panel_categories')
    .select('sort_order')
    .eq('tenant_id', tenantId)
    .order('sort_order', { ascending: false })
    .limit(1)

  const nextOrder = (existing?.[0]?.sort_order ?? -1) + 1

  const { error } = await supabase
    .from('panel_categories')
    .insert([{ tenant_id: tenantId, name, sort_order: nextOrder }])

  if (error) {
    if (error.code === '23505') return { error: 'A category with this name already exists' }
    return { error: error.message }
  }

  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/code-to-code')
  return { success: true }
}

// Panels referencing this category keep their row — the FK is ON DELETE SET NULL,
// so they simply fall back to "no category".
export async function deletePanelCategory(id) {
  const featureOff = await featureOffError('code_to_code')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  if (!tenantId) return { error: 'No tenant selected' }

  const { error } = await supabase
    .from('panel_categories')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/code-to-code')
  return { success: true }
}

// How many panels would be left without a category if this one is deleted.
export async function countPanelsInCategory(id) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { count, error } = await supabase
    .from('panels')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId)
    .eq('category_id', id)

  if (error) return 0
  return count || 0
}
