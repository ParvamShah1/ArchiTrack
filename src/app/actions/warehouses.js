'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { featureOffError } from '@/lib/feature-guard'
import { revalidatePath } from 'next/cache'
import { getUserRole } from './auth'

// Warehouses: physical locations a tenant's stock is split across. Sizes,
// thicknesses, grades and companies are shared; only quantities differ.

async function requireManager(action) {
  const role = await getUserRole()
  if (role !== 'owner' && role !== 'manager') {
    return { error: `Only owners and managers can ${action}` }
  }
  return null
}

async function blockViewer() {
  const role = await getUserRole()
  if (role === 'viewer') return { error: 'Viewers cannot move stock' }
  return null
}

// All warehouses for the current tenant, default first. Every tenant has at
// least one (seeded by the migration / onboarding); self-heal if not.
export async function getWarehouses() {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return []

  const { data, error } = await supabase
    .from('warehouses')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('is_default', { ascending: false })
    .order('sort_order')
    .order('created_at')

  if (error) {
    console.error('Error fetching warehouses:', error)
    return []
  }
  if (data && data.length > 0) return data

  const { data: created, error: createError } = await supabase
    .from('warehouses')
    .insert([{ tenant_id: tenantId, name: 'Main', is_default: true }])
    .select('*')
    .single()
  if (createError) {
    console.error('Error creating default warehouse:', createError)
    return []
  }
  return [created]
}

function parseWarehouse(formData) {
  const name = formData.get('name')?.trim()
  if (!name) return { error: 'Warehouse name is required' }
  return {
    values: {
      name,
      address: formData.get('address')?.trim() || null,
    },
  }
}

export async function createWarehouse(formData) {
  const featureOff = await featureOffError('inventory')
  if (featureOff) return { error: featureOff }
  const blocked = await requireManager('add warehouses')
  if (blocked) return blocked

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const parsed = parseWarehouse(formData)
  if (parsed.error) return { error: parsed.error }

  const { data: existing } = await supabase
    .from('warehouses')
    .select('id, name, sort_order')
    .eq('tenant_id', tenantId)
  if ((existing || []).some(w => w.name.toLowerCase() === parsed.values.name.toLowerCase())) {
    return { error: `A warehouse named "${parsed.values.name}" already exists` }
  }
  const sortOrder = (existing || []).reduce((m, w) => Math.max(m, w.sort_order || 0), 0) + 1

  const { data: warehouse, error } = await supabase
    .from('warehouses')
    .insert([{
      tenant_id: tenantId,
      ...parsed.values,
      is_default: (existing || []).length === 0,
      sort_order: sortOrder,
    }])
    .select('*')
    .single()

  if (error) return { error: error.message }

  // Give the new warehouse a zero-stock grid for every company, same as
  // adding a company gives every warehouse a grid.
  const { syncAllInventory } = await import('./inventory-generator')
  const sync = await syncAllInventory(tenantId)

  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/inventory', 'layout')
  if (sync.error) {
    return { success: true, warehouse, warning: `Warehouse added, but inventory rows could not be created: ${sync.error}` }
  }
  return { success: true, warehouse, added: sync.added }
}

export async function updateWarehouse(id, formData) {
  const featureOff = await featureOffError('inventory')
  if (featureOff) return { error: featureOff }
  const blocked = await requireManager('edit warehouses')
  if (blocked) return blocked

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const parsed = parseWarehouse(formData)
  if (parsed.error) return { error: parsed.error }

  const { data: clash } = await supabase
    .from('warehouses')
    .select('id')
    .eq('tenant_id', tenantId)
    .ilike('name', parsed.values.name)
    .neq('id', id)
    .limit(1)
  if (clash && clash.length > 0) {
    return { error: `A warehouse named "${parsed.values.name}" already exists` }
  }

  const { error } = await supabase
    .from('warehouses')
    .update({ ...parsed.values, updated_at: new Date().toISOString() })
    .eq('tenant_id', tenantId)
    .eq('id', id)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/inventory', 'layout')
  return { success: true }
}

export async function setDefaultWarehouse(id) {
  const featureOff = await featureOffError('inventory')
  if (featureOff) return { error: featureOff }
  const blocked = await requireManager('change the default warehouse')
  if (blocked) return blocked

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { data: target } = await supabase
    .from('warehouses')
    .select('id')
    .eq('tenant_id', tenantId)
    .eq('id', id)
    .maybeSingle()
  if (!target) return { error: 'Warehouse not found' }

  // Partial unique index allows one default per tenant: clear first, then set.
  const { error: clearError } = await supabase
    .from('warehouses')
    .update({ is_default: false })
    .eq('tenant_id', tenantId)
    .eq('is_default', true)
  if (clearError) return { error: clearError.message }

  const { error } = await supabase
    .from('warehouses')
    .update({ is_default: true })
    .eq('tenant_id', tenantId)
    .eq('id', id)
  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/inventory', 'layout')
  return { success: true }
}

export async function deleteWarehouse(id) {
  const featureOff = await featureOffError('inventory')
  if (featureOff) return { error: featureOff }
  const blocked = await requireManager('delete warehouses')
  if (blocked) return blocked

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { data: warehouses } = await supabase
    .from('warehouses')
    .select('id, name, is_default')
    .eq('tenant_id', tenantId)
  const target = (warehouses || []).find(w => w.id === id)
  if (!target) return { error: 'Warehouse not found' }
  if ((warehouses || []).length <= 1) return { error: 'You need at least one warehouse' }
  if (target.is_default) return { error: 'Make another warehouse the default before deleting this one' }

  const { count: stocked } = await supabase
    .from('inventory')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId)
    .eq('warehouse_id', id)
    .gt('quantity', 0)
  if (stocked > 0) {
    return { error: `"${target.name}" still holds stock in ${stocked} item${stocked === 1 ? '' : 's'}. Transfer it out first.` }
  }

  // Remaining rows are all zero stock. Challan/quotation lines that pointed
  // at them keep their text; only the inventory link is cleared (FK SET NULL).
  const { error: rowsError } = await supabase
    .from('inventory')
    .delete()
    .eq('tenant_id', tenantId)
    .eq('warehouse_id', id)
  if (rowsError) return { error: rowsError.message }

  const { error } = await supabase
    .from('warehouses')
    .delete()
    .eq('tenant_id', tenantId)
    .eq('id', id)
  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/inventory', 'layout')
  return { success: true }
}

// Move `quantity` of one inventory row into the matching row of another
// warehouse (created on the fly if missing) and log it.
export async function transferStock({ inventoryId, toWarehouseId, quantity, notes }) {
  const featureOff = await featureOffError('inventory')
  if (featureOff) return { error: featureOff }
  const blocked = await blockViewer()
  if (blocked) return blocked

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const qty = parseInt(quantity, 10)
  if (!Number.isInteger(qty) || qty <= 0) return { error: 'Enter a quantity greater than zero' }
  if (!inventoryId || !toWarehouseId) return { error: 'Pick an item and a destination warehouse' }

  const { data: source, error: sourceError } = await supabase
    .from('inventory')
    .select('*, company:companies(name, show_name_on_items)')
    .eq('tenant_id', tenantId)
    .eq('id', inventoryId)
    .single()
  if (sourceError || !source) return { error: 'Item not found' }
  if (!source.warehouse_id) return { error: 'This item is not assigned to a warehouse yet. Reload and try again.' }
  if (source.warehouse_id === toWarehouseId) return { error: 'Source and destination warehouse are the same' }
  if (source.quantity < qty) return { error: `Only ${source.quantity} in stock at the source warehouse` }

  const { data: dest } = await supabase
    .from('warehouses')
    .select('id, name')
    .eq('tenant_id', tenantId)
    .eq('id', toWarehouseId)
    .maybeSingle()
  if (!dest) return { error: 'Destination warehouse not found' }

  // Find (or create) the same product in the destination warehouse
  let query = supabase
    .from('inventory')
    .select('id, quantity')
    .eq('tenant_id', tenantId)
    .eq('product_type', source.product_type)
    .eq('warehouse_id', toWarehouseId)
  for (const col of ['company_id', 'grade', 'measurement', 'thickness']) {
    query = source[col] == null ? query.is(col, null) : query.eq(col, source[col])
  }
  const { data: targetRows, error: targetError } = await query.limit(1)
  if (targetError) return { error: targetError.message }

  let target = targetRows?.[0]
  if (!target) {
    const { data: created, error: createError } = await supabase
      .from('inventory')
      .insert([{
        tenant_id: tenantId,
        product_type: source.product_type,
        company_id: source.company_id,
        warehouse_id: toWarehouseId,
        grade: source.grade,
        measurement: source.measurement,
        thickness: source.thickness,
        quantity: 0,
        notes: null,
      }])
      .select('id, quantity')
      .single()
    if (createError) return { error: createError.message }
    target = created
  }

  // Decrement first; if the increment fails, put the stock back.
  const { error: decError } = await supabase
    .from('inventory')
    .update({ quantity: source.quantity - qty })
    .eq('tenant_id', tenantId)
    .eq('id', source.id)
  if (decError) return { error: decError.message }

  const { error: incError } = await supabase
    .from('inventory')
    .update({ quantity: (target.quantity || 0) + qty })
    .eq('tenant_id', tenantId)
    .eq('id', target.id)
  if (incError) {
    await supabase
      .from('inventory')
      .update({ quantity: source.quantity })
      .eq('tenant_id', tenantId)
      .eq('id', source.id)
    return { error: incError.message }
  }

  const { error: logError } = await supabase
    .from('stock_transfers')
    .insert([{
      tenant_id: tenantId,
      from_warehouse_id: source.warehouse_id,
      to_warehouse_id: toWarehouseId,
      product_type: source.product_type,
      company_id: source.company_id,
      company_name: source.company?.name || null,
      grade: source.grade,
      measurement: source.measurement,
      thickness: source.thickness,
      quantity: qty,
      notes: notes?.trim() || null,
    }])
  if (logError) console.error('Stock moved but transfer log failed:', logError)

  revalidatePath('/dashboard/inventory', 'layout')
  return { success: true, remaining: source.quantity - qty }
}

// Recent transfers, newest first, with warehouse names and the member who
// made each one.
export async function getStockTransfers(limit = 200) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return []

  const [{ data, error }, { data: members }] = await Promise.all([
    supabase
      .from('stock_transfers')
      .select(`
        *,
        from_warehouse:warehouses!stock_transfers_from_warehouse_id_fkey(name),
        to_warehouse:warehouses!stock_transfers_to_warehouse_id_fkey(name)
      `)
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .limit(limit),
    supabase
      .from('tenant_members')
      .select('user_id, email')
      .eq('tenant_id', tenantId),
  ])

  if (error) {
    console.error('Error fetching stock transfers:', error)
    return []
  }

  const emailByUser = new Map((members || []).map(m => [m.user_id, m.email]))
  return (data || []).map(t => ({ ...t, created_by_email: emailByUser.get(t.created_by) || null }))
}
