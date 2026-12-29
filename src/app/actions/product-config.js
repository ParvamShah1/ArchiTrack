'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { syncInventoryForProductType, pruneInventoryValue, normalizeDimValue } from './inventory-generator'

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

// Numeric tuple for a config value: "4mm" → [4], "8×4" → [8, 4], "7x2.5" → [7, 2.5].
// Null when the value carries no number at all.
function numericKey(value) {
  const nums = String(value).match(/\d+(\.\d+)?/g)
  return nums ? nums.map(Number) : null
}

function compareKeys(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? -Infinity
    const y = b[i] ?? -Infinity
    if (x !== y) return x < y ? -1 : 1
  }
  return 0
}

// Insert `value` into `list` keeping its existing numeric order, so adding
// "4mm" to [6mm, 8mm, 12mm] lands first rather than last. If the list is not
// already sorted (ascending or descending) or contains non-numeric values,
// the value is appended so we never reshuffle a deliberately custom order.
function insertInOrder(list, value) {
  const keys = list.map(numericKey)
  const newKey = numericKey(value)
  if (list.length < 2 || !newKey || keys.some(k => !k)) return [...list, value]

  const cmps = keys.slice(1).map((k, i) => compareKeys(keys[i], k))
  const ascending = cmps.every(c => c <= 0)
  const descending = cmps.every(c => c >= 0)
  if (!ascending && !descending) return [...list, value]

  const dir = ascending ? 1 : -1
  let idx = list.length
  for (let i = 0; i < keys.length; i++) {
    if (compareKeys(newKey, keys[i]) * dir < 0) { idx = i; break }
  }
  return [...list.slice(0, idx), value, ...list.slice(idx)]
}

// Add a single value to a config array
export async function addConfigValue(productType, field, value) {
  const config = await getProductConfig(productType)
  if (!config) return { error: 'Config not found' }

  const current = config[field] || []
  if (current.includes(value)) {
    return { error: `"${value}" already exists` }
  }
  const normalizedNew = await normalizeDimValue(value)
  for (const existingValue of current) {
    if (await normalizeDimValue(existingValue) === normalizedNew) {
      return { error: `"${value}" is the same as existing "${existingValue}"` }
    }
  }

  const updated = insertInOrder(current, value)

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

  // Propagate to companies that already exist: create the new combos so the
  // value shows up on every company's grid right away.
  const sync = await syncInventoryForProductType(productType, tenantId)

  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/inventory', 'layout')
  if (sync.error) {
    return { success: true, warning: `Saved, but inventory could not be updated: ${sync.error}` }
  }
  return { success: true, added: sync.added, companies: sync.companies, values: updated }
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

  // Drop the now-unused rows, but only ones with zero stock and no challan or
  // quotation pointing at them. Rows holding stock stay visible on the grid.
  const prune = await pruneInventoryValue(productType, field, value, tenantId)

  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/inventory', 'layout')
  if (prune.error) {
    return { success: true, warning: `Removed, but inventory could not be cleaned up: ${prune.error}` }
  }
  return {
    success: true,
    deleted: prune.deleted,
    retained: prune.retained,
    retainedCompanies: prune.retainedCompanies,
  }
}
