'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'

// Get all challans (kept for any caller that needs the full list with items)
export async function getChallans() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('challans')
    .select(`
      *,
      challan_items(*)
    `)
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Error fetching challans:', error)
    return []
  }

  return data
}

const CHALLANS_PAGE_SIZE = 50

// Paginated list view — selects only the columns the list needs and fetches
// just the item count rather than every challan_item row.
export async function getChallansPage({ page = 1, pageSize = CHALLANS_PAGE_SIZE } = {}) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * pageSize
  const to = from + pageSize - 1

  const { data, count, error } = await supabase
    .from('challans')
    .select(
      'id, challan_number, customer_name, customer_id, date, total_amount, is_walkin, created_at, challan_items(count)',
      { count: 'estimated' }
    )
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .range(from, to)

  if (error) {
    console.error('Error fetching challans page:', error)
    return { data: [], count: 0, page: safePage, pageSize }
  }

  const normalized = (data || []).map(c => ({
    ...c,
    items_count: c.challan_items?.[0]?.count || 0,
  }))

  return { data: normalized, count: count || 0, page: safePage, pageSize }
}

// Get single challan
export async function getChallan(id) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('challans')
    .select(`
      *,
      challan_items(*)
    `)
    .eq('id', id)
    .single()

  if (error) {
    console.error('Error fetching challan:', error)
    return null
  }

  return data
}

// Get next challan number (race-safe via DB function)
export async function getNextChallanNumber() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .rpc('next_challan_number', { p_tenant_id: tenantId })

  if (error) {
    console.error('Error getting next challan number:', error)
    return '001'
  }

  return data
}

// Create challan
export async function createChallan(formData) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  try {
    // Get next challan number
    const challanNumber = await getNextChallanNumber()

    // Parse items from form data
    const itemsJson = formData.get('items')
    const items = JSON.parse(itemsJson)

    // Get tax, transport, and labour values
    const cgstPercentage = parseFloat(formData.get('cgst_percentage')) || 0
    const sgstPercentage = parseFloat(formData.get('sgst_percentage')) || 0
    const transportCharges = parseFloat(formData.get('transport_charges')) || 0
    const labourCharges = parseFloat(formData.get('labour_charges')) || 0

    // Calculate subtotal (items only)
    const subtotal = items.reduce((sum, item) => sum + (item.amount || 0), 0)

    // Calculate tax amounts
    const cgstAmount = (subtotal * cgstPercentage) / 100
    const sgstAmount = (subtotal * sgstPercentage) / 100

    // Calculate total: subtotal + taxes + transport + labour
    const totalAmount = subtotal + cgstAmount + sgstAmount + transportCharges + labourCharges

    // Create challan
    const { data: challan, error: challanError } = await supabase
      .from('challans')
      .insert([{
        tenant_id: tenantId,
        challan_number: challanNumber,
        customer_name: formData.get('customer_name'),
        customer_id: formData.get('customer_id') || null,
        site_id: formData.get('site_id') || null,
        site_address: formData.get('site_address'),
        phone: formData.get('phone'),
        additional_phone: formData.get('additional_phone'),
        date: formData.get('date'),
        subtotal: subtotal,
        cgst_percentage: cgstPercentage,
        sgst_percentage: sgstPercentage,
        cgst_amount: cgstAmount,
        sgst_amount: sgstAmount,
        transport_charges: transportCharges,
        labour_charges: labourCharges,
        total_amount: totalAmount,
        notes: formData.get('notes') || null,
        is_walkin: formData.get('is_walkin') === 'true'
      }])
      .select()
      .single()

    if (challanError) {
      return { error: challanError.message }
    }

    // Batch-insert all challan items in one call
    const { error: itemsError } = await supabase
      .from('challan_items')
      .insert(items.map(item => ({
        tenant_id: tenantId,
        challan_id: challan.id,
        description: item.description,
        quantity: item.quantity,
        rate: item.rate,
        amount: item.amount,
        inventory_id: item.inventory_id || null,
      })))

    if (itemsError) {
      return { error: itemsError.message }
    }

    // Batch-deduct inventory: fetch all affected rows once, compute deltas, then upsert
    const inventoryDeductions = items.filter(i => i.inventory_id)
    if (inventoryDeductions.length > 0) {
      const invIds = [...new Set(inventoryDeductions.map(i => i.inventory_id))]

      const { data: invRows, error: invFetchError } = await supabase
        .from('inventory')
        .select('id, quantity')
        .in('id', invIds)

      if (invFetchError) {
        return { error: 'Failed to fetch inventory: ' + invFetchError.message }
      }

      const qtyById = new Map(invRows.map(r => [r.id, r.quantity]))
      // Sum requested deductions per inventory_id (same product may appear on multiple lines)
      const deductById = new Map()
      for (const i of inventoryDeductions) {
        deductById.set(i.inventory_id, (deductById.get(i.inventory_id) || 0) + i.quantity)
      }

      const updates = []
      for (const [id, deduct] of deductById) {
        const newQty = (qtyById.get(id) || 0) - deduct
        if (newQty < 0) {
          const offending = items.find(it => it.inventory_id === id)
          return { error: `Insufficient stock for ${offending?.description || 'item'}` }
        }
        updates.push({ id, quantity: newQty })
      }

      // Parallel single-row updates — Supabase has no atomic batch update for non-keyed columns
      const updateResults = await Promise.all(
        updates.map(u =>
          supabase.from('inventory').update({ quantity: u.quantity }).eq('id', u.id)
        )
      )
      const updateErr = updateResults.find(r => r.error)
      if (updateErr) {
        return { error: 'Failed to update inventory: ' + updateErr.error.message }
      }
    }

    revalidatePath('/dashboard/challans')
    revalidatePath('/dashboard')
    return { success: true, challanId: challan.id }
  } catch (error) {
    return { error: error.message }
  }
}

// Update challan
export async function updateChallan(challanId, formData) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  try {
    // Parse new items from form data
    const itemsJson = formData.get('items')
    const newItems = JSON.parse(itemsJson)

    // Get existing challan with items
    const { data: existingChallan, error: fetchError } = await supabase
      .from('challans')
      .select('*, challan_items(*)')
      .eq('id', challanId)
      .single()

    if (fetchError) {
      return { error: 'Failed to fetch challan: ' + fetchError.message }
    }

    // 1. Restore inventory for old items — batch fetch + parallel updates
    const oldDeductions = existingChallan.challan_items.filter(i => i.inventory_id)
    if (oldDeductions.length > 0) {
      const oldIds = [...new Set(oldDeductions.map(i => i.inventory_id))]
      const { data: oldRows } = await supabase
        .from('inventory')
        .select('id, quantity')
        .in('id', oldIds)

      const oldQtyById = new Map((oldRows || []).map(r => [r.id, r.quantity]))
      const restoreById = new Map()
      for (const i of oldDeductions) {
        restoreById.set(i.inventory_id, (restoreById.get(i.inventory_id) || 0) + i.quantity)
      }

      await Promise.all(
        [...restoreById].map(([id, restore]) =>
          supabase
            .from('inventory')
            .update({ quantity: (oldQtyById.get(id) || 0) + restore })
            .eq('id', id)
        )
      )
    }

    // 2. Delete old challan items
    const { error: deleteItemsError } = await supabase
      .from('challan_items')
      .delete()
      .eq('challan_id', challanId)

    if (deleteItemsError) {
      return { error: 'Failed to delete old items: ' + deleteItemsError.message }
    }

    // 3. Calculate new totals
    const cgstPercentage = parseFloat(formData.get('cgst_percentage')) || 0
    const sgstPercentage = parseFloat(formData.get('sgst_percentage')) || 0
    const transportCharges = parseFloat(formData.get('transport_charges')) || 0
    const labourCharges = parseFloat(formData.get('labour_charges')) || 0

    const subtotal = newItems.reduce((sum, item) => sum + (item.amount || 0), 0)
    const cgstAmount = (subtotal * cgstPercentage) / 100
    const sgstAmount = (subtotal * sgstPercentage) / 100
    const totalAmount = subtotal + cgstAmount + sgstAmount + transportCharges + labourCharges

    // 4. Update challan record
    const { error: updateError } = await supabase
      .from('challans')
      .update({
        customer_name: formData.get('customer_name'),
        customer_id: formData.get('customer_id') || null,
        site_id: formData.get('site_id') || null,
        site_address: formData.get('site_address'),
        phone: formData.get('phone'),
        additional_phone: formData.get('additional_phone'),
        date: formData.get('date'),
        subtotal,
        cgst_percentage: cgstPercentage,
        sgst_percentage: sgstPercentage,
        cgst_amount: cgstAmount,
        sgst_amount: sgstAmount,
        transport_charges: transportCharges,
        labour_charges: labourCharges,
        total_amount: totalAmount,
        notes: formData.get('notes') || null,
        is_walkin: formData.get('is_walkin') === 'true'
      })
      .eq('id', challanId)

    if (updateError) {
      return { error: updateError.message }
    }

    // 5. Batch-insert new challan items
    const { error: newItemsError } = await supabase
      .from('challan_items')
      .insert(newItems.map(item => ({
        tenant_id: tenantId,
        challan_id: challanId,
        description: item.description,
        quantity: item.quantity,
        rate: item.rate,
        amount: item.amount,
        inventory_id: item.inventory_id || null,
      })))

    if (newItemsError) {
      return { error: newItemsError.message }
    }

    // 6. Batch-deduct inventory for the new items
    const newDeductions = newItems.filter(i => i.inventory_id)
    if (newDeductions.length > 0) {
      const newIds = [...new Set(newDeductions.map(i => i.inventory_id))]

      const { data: newRows, error: newFetchErr } = await supabase
        .from('inventory')
        .select('id, quantity')
        .in('id', newIds)

      if (newFetchErr) {
        return { error: 'Failed to fetch inventory: ' + newFetchErr.message }
      }

      const newQtyById = new Map(newRows.map(r => [r.id, r.quantity]))
      const deductById = new Map()
      for (const i of newDeductions) {
        deductById.set(i.inventory_id, (deductById.get(i.inventory_id) || 0) + i.quantity)
      }

      const updates = []
      for (const [id, deduct] of deductById) {
        const finalQty = (newQtyById.get(id) || 0) - deduct
        if (finalQty < 0) {
          const offending = newItems.find(it => it.inventory_id === id)
          return { error: `Insufficient stock for ${offending?.description || 'item'}` }
        }
        updates.push({ id, quantity: finalQty })
      }

      const results = await Promise.all(
        updates.map(u =>
          supabase.from('inventory').update({ quantity: u.quantity }).eq('id', u.id)
        )
      )
      const errRes = results.find(r => r.error)
      if (errRes) {
        return { error: 'Failed to update inventory: ' + errRes.error.message }
      }
    }

    revalidatePath('/dashboard/challans')
    revalidatePath('/dashboard')
    return { success: true, challanId }
  } catch (error) {
    return { error: error.message }
  }
}

// Delete challan (does NOT restore inventory) - Manager only
export async function deleteChallan(id) {
  const supabase = await createClient()

  // Check if user is manager
  const { getUserRole } = await import('./auth')
  const role = await getUserRole()

  if (role !== 'manager' && role !== 'owner') {
    return { error: 'Unauthorized: Only managers can delete challans' }
  }

  const { error } = await supabase
    .from('challans')
    .delete()
    .eq('id', id)

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/challans')
  revalidatePath('/dashboard')
  return { success: true }
}
