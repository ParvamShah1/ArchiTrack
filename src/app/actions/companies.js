'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { featureOffError } from '@/lib/feature-guard'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getUserRole } from './auth'

async function blockViewer() {
  const role = await getUserRole()
  if (role === 'viewer') return { error: 'Viewers cannot modify companies' }
  return null
}

// Get all companies, optionally filtered by product type
export async function getCompanies(productType = null) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  let query = supabase
    .from('companies')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('name')

  if (productType) {
    query = query.eq('product_type', productType)
  }

  const { data, error } = await query

  if (error) {
    console.error('Error fetching companies:', error)
    return []
  }

  return data
}

// Get single company
export async function getCompany(id) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { data, error } = await supabase
    .from('companies')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('id', id)
    .single()

  if (error) {
    console.error('Error fetching company:', error)
    return null
  }

  return data
}

// Create company
export async function createCompany(formData) {
  const featureOff = await featureOffError('inventory')
  if (featureOff) return { error: featureOff }
  const blocked = await blockViewer()
  if (blocked) return blocked

  const supabase = await createClient()
  const tenantId = await getTenantId()

  const productType = formData.get('product_type')
  const slug = formData.get('slug')

  const { data, error } = await supabase
    .from('companies')
    .insert([{
      tenant_id: tenantId,
      name: formData.get('name'),
      product_type: productType,
    }])
    .select()
    .single()

  if (error) return { error: error.message }

  // Auto-generate inventory combinations for this company
  const { generateInventoryForCompany } = await import('./inventory-generator')
  await generateInventoryForCompany(data.id, productType, tenantId)

  revalidatePath('/dashboard/inventory')
  redirect(`/dashboard/inventory/${slug}/companies`)
}

// Update company
export async function updateCompany(id, formData) {
  const featureOff = await featureOffError('inventory')
  if (featureOff) return { error: featureOff }
  const blocked = await blockViewer()
  if (blocked) return blocked

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const slug = formData.get('slug')

  const { error } = await supabase
    .from('companies')
    .update({ name: formData.get('name') })
    .eq('tenant_id', tenantId)
    .eq('id', id)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/inventory')
  redirect(`/dashboard/inventory/${slug}/companies`)
}

// Delete company
export async function deleteCompany(id) {
  const featureOff = await featureOffError('inventory')
  if (featureOff) return { error: featureOff }
  const blocked = await blockViewer()
  if (blocked) return blocked

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  // Refuse while any warehouse still holds stock for this company.
  const { data: stocked } = await supabase
    .from('inventory')
    .select('id, warehouse:warehouses(name)')
    .eq('tenant_id', tenantId)
    .eq('company_id', id)
    .gt('quantity', 0)
    .limit(50)
  if (stocked && stocked.length > 0) {
    const names = [...new Set(stocked.map(r => r.warehouse?.name).filter(Boolean))]
    return {
      error: `This company still has stock${names.length ? ` in ${names.join(', ')}` : ''}. Move or clear it before deleting.`,
    }
  }

  const { error } = await supabase
    .from('companies')
    .delete()
    .eq('tenant_id', tenantId)
    .eq('id', id)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/inventory')
  return { success: true }
}
