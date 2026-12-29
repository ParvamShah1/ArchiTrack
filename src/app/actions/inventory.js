'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { featureOffError } from '@/lib/feature-guard'
import { revalidatePath } from 'next/cache'
import { permissionError } from '@/lib/permission-guard'

// Viewers can't touch inventory by default — not create, edit, delete, or stock
// changes; the owner can change that per member (lib/permissions.js).
async function blockViewer(key = 'inventory.edit') {
  const denied = await permissionError(key)
  return denied ? { error: denied } : null
}

// Get all inventory items
export async function getInventory() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('inventory')
    .select(`
      *,
      company:companies(name, show_name_on_items),
      warehouse:warehouses(name, is_default)
    `)
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Error fetching inventory:', error)
    return []
  }

  return data
}

// Get inventory by company
export async function getInventoryByCompany(companyId) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { data, error } = await supabase
    .from('inventory')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('company_id', companyId)
    .order('measurement')

  if (error) {
    console.error('Error fetching inventory:', error)
    return []
  }

  return data
}

// Get single inventory item
export async function getInventoryItem(id) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { data, error } = await supabase
    .from('inventory')
    .select(`
      *,
      company:companies(name, show_name_on_items)
    `)
    .eq('tenant_id', tenantId)
    .eq('id', id)
    .single()

  if (error) {
    console.error('Error fetching inventory item:', error)
    return null
  }

  return data
}

// Create or update inventory item (upsert to prevent duplicates)
export async function createInventoryItem(formData) {
  const featureOff = await featureOffError('inventory')
  if (featureOff) return { error: featureOff }
  const blocked = await blockViewer()
  if (blocked) return blocked

  const supabase = await createClient()
  const tenantId = await getTenantId()

  const productType = formData.get('product_type')
  const quantity = parseInt(formData.get('quantity'))

  const inventoryData = {
    tenant_id: tenantId,
    product_type: productType,
    company_id: formData.get('company_id') || null,
    grade: formData.get('grade') || null,
    measurement: formData.get('measurement') || null,
    thickness: formData.get('thickness'),
    quantity: quantity,
    notes: formData.get('notes') || null,
  }

  // Check if item already exists (same product, company, grade, measurement, thickness)
  let query = supabase
    .from('inventory')
    .select('id, quantity')
    .eq('tenant_id', tenantId)
    .eq('product_type', productType)
    .eq('thickness', inventoryData.thickness)

  if (inventoryData.company_id) {
    query = query.eq('company_id', inventoryData.company_id)
  } else {
    query = query.is('company_id', null)
  }

  if (inventoryData.grade) {
    query = query.eq('grade', inventoryData.grade)
  } else {
    query = query.is('grade', null)
  }

  if (inventoryData.measurement) {
    query = query.eq('measurement', inventoryData.measurement)
  } else {
    query = query.is('measurement', null)
  }

  const { data: existing } = await query.maybeSingle()

  if (existing) {
    const newQuantity = existing.quantity + quantity
    const { error } = await supabase
      .from('inventory')
      .update({ quantity: newQuantity })
      .eq('tenant_id', tenantId)
      .eq('id', existing.id)

    if (error) return { error: error.message }
  } else {
    const { error } = await supabase
      .from('inventory')
      .insert([inventoryData])

    if (error) return { error: error.message }
  }

  revalidatePath('/dashboard/inventory')
  return { success: true }
}

// Update inventory item
export async function updateInventoryItem(id, formData) {
  const featureOff = await featureOffError('inventory')
  if (featureOff) return { error: featureOff }
  const blocked = await blockViewer()
  if (blocked) return blocked

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const inventoryData = {
    product_type: formData.get('product_type'),
    company_id: formData.get('company_id') || null,
    grade: formData.get('grade') || null,
    measurement: formData.get('measurement') || null,
    thickness: formData.get('thickness'),
    quantity: parseInt(formData.get('quantity')),
    notes: formData.get('notes') || null,
  }

  const { error } = await supabase
    .from('inventory')
    .update(inventoryData)
    .eq('tenant_id', tenantId)
    .eq('id', id)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/inventory')
  return { success: true }
}

// Delete inventory item
export async function deleteInventoryItem(id) {
  const featureOff = await featureOffError('inventory')
  if (featureOff) return { error: featureOff }
  const blocked = await blockViewer('inventory.delete')
  if (blocked) return blocked

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { error } = await supabase
    .from('inventory')
    .delete()
    .eq('tenant_id', tenantId)
    .eq('id', id)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/inventory')
  return { success: true }
}

// Quick stock update (add or remove quantity)
export async function updateStock(id, quantityChange) {
  const featureOff = await featureOffError('inventory')
  if (featureOff) return { error: featureOff }
  const blocked = await blockViewer()
  if (blocked) return blocked

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { data: item, error: fetchError } = await supabase
    .from('inventory')
    .select('quantity')
    .eq('tenant_id', tenantId)
    .eq('id', id)
    .single()

  if (fetchError) return { error: fetchError.message }

  const newQuantity = item.quantity + quantityChange
  if (newQuantity < 0) return { error: 'Insufficient stock' }

  const { error: updateError } = await supabase
    .from('inventory')
    .update({ quantity: newQuantity })
    .eq('tenant_id', tenantId)
    .eq('id', id)

  if (updateError) return { error: updateError.message }

  revalidatePath('/dashboard/inventory')
  return { success: true, newQuantity }
}
