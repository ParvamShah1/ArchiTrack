'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'

// Get all product configs for current tenant
export async function getProductConfigs() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('product_config')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('product_type')

  if (error) {
    console.error('Error fetching product configs:', error)
    return []
  }

  return data
}

// Get single product config
export async function getProductConfig(productType) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('product_config')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('product_type', productType)
    .single()

  if (error) {
    return null
  }

  return data
}

// Update measurements for a product type
export async function updateMeasurements(productType, measurements) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { error } = await supabase
    .from('product_config')
    .update({ measurements })
    .eq('tenant_id', tenantId)
    .eq('product_type', productType)

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/settings')
  return { success: true }
}

// Update thicknesses for a product type
export async function updateThicknesses(productType, thicknesses) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { error } = await supabase
    .from('product_config')
    .update({ thicknesses })
    .eq('tenant_id', tenantId)
    .eq('product_type', productType)

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/settings')
  return { success: true }
}

// Update grades for a product type
export async function updateGrades(productType, grades) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { error } = await supabase
    .from('product_config')
    .update({ grades })
    .eq('tenant_id', tenantId)
    .eq('product_type', productType)

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/settings')
  return { success: true }
}

// Add a single value to a config array
export async function addConfigValue(productType, field, value) {
  const config = await getProductConfig(productType)
  if (!config) return { error: 'Config not found' }

  const current = config[field] || []
  if (current.includes(value)) {
    return { error: `"${value}" already exists` }
  }

  const updated = [...current, value]

  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { error } = await supabase
    .from('product_config')
    .update({ [field]: updated })
    .eq('tenant_id', tenantId)
    .eq('product_type', productType)

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/settings')
  return { success: true }
}

// Remove a single value from a config array
export async function removeConfigValue(productType, field, value) {
  const config = await getProductConfig(productType)
  if (!config) return { error: 'Config not found' }

  const current = config[field] || []
  const updated = current.filter(v => v !== value)

  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { error } = await supabase
    .from('product_config')
    .update({ [field]: updated })
    .eq('tenant_id', tenantId)
    .eq('product_type', productType)

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/settings')
  return { success: true }
}
