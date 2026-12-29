'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'

function generateSlug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

const RESERVED_SLUGS = ['new', 'companies', 'settings', 'api', 'setup']

export async function getProductTypes() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('product_types')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('sort_order')

  if (error) {
    console.error('Error fetching product types:', error)
    return []
  }

  return data
}

export async function getProductTypeBySlug(slug) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('product_types')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('slug', slug)
    .single()

  if (error) return null
  return data
}

export async function createProductType(formData) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const name = formData.get('name')?.trim()
  if (!name) return { error: 'Name is required' }

  const slug = generateSlug(name)
  if (RESERVED_SLUGS.includes(slug)) {
    return { error: `"${name}" is a reserved name. Please choose a different name.` }
  }

  // Get next sort_order
  const { data: existing } = await supabase
    .from('product_types')
    .select('sort_order')
    .eq('tenant_id', tenantId)
    .order('sort_order', { ascending: false })
    .limit(1)

  const nextOrder = (existing?.[0]?.sort_order ?? -1) + 1

  const { error } = await supabase
    .from('product_types')
    .insert([{ tenant_id: tenantId, name, slug, sort_order: nextOrder }])

  if (error) {
    if (error.code === '23505') return { error: 'A product type with this name already exists' }
    return { error: error.message }
  }

  // Create empty product_config row
  await supabase
    .from('product_config')
    .insert([{
      tenant_id: tenantId,
      product_type: name,
      measurements: [],
      thicknesses: [],
      grades: []
    }])

  revalidatePath('/dashboard/inventory')
  revalidatePath('/dashboard/settings')
  return { success: true }
}

export async function deleteProductType(id) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  // Get the product type name before deleting
  const { data: productType } = await supabase
    .from('product_types')
    .select('name')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .single()

  if (!productType) return { error: 'Product type not found' }

  // Delete related data
  await supabase.from('inventory').delete().eq('tenant_id', tenantId).eq('product_type', productType.name)
  await supabase.from('companies').delete().eq('tenant_id', tenantId).eq('product_type', productType.name)
  await supabase.from('product_config').delete().eq('tenant_id', tenantId).eq('product_type', productType.name)

  const { error } = await supabase
    .from('product_types')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/inventory')
  revalidatePath('/dashboard/settings')
  return { success: true }
}
