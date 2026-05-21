'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'

// Get all challans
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

    // Create challan items and deduct inventory
    for (const item of items) {
      // Insert challan item
      const { error: itemError } = await supabase
        .from('challan_items')
        .insert([{
          tenant_id: tenantId,
          challan_id: challan.id,
          description: item.description,
          quantity: item.quantity,
          rate: item.rate,
          amount: item.amount,
          inventory_id: item.inventory_id || null
        }])

      if (itemError) {
        return { error: itemError.message }
      }

      // Deduct from inventory if inventory_id exists
      if (item.inventory_id) {
        const { data: inventoryItem, error: fetchError } = await supabase
          .from('inventory')
          .select('quantity')
          .eq('id', item.inventory_id)
          .single()

        if (fetchError) {
          return { error: 'Failed to fetch inventory: ' + fetchError.message }
        }

        const newQuantity = inventoryItem.quantity - item.quantity

        if (newQuantity < 0) {
          return { error: `Insufficient stock for ${item.description}` }
        }

        const { error: updateError } = await supabase
          .from('inventory')
          .update({ quantity: newQuantity })
          .eq('id', item.inventory_id)

        if (updateError) {
          return { error: 'Failed to update inventory: ' + updateError.message }
        }
      }
    }

    revalidatePath('/dashboard/challans')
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

    // 1. Restore inventory for old items (add back quantities)
    for (const oldItem of existingChallan.challan_items) {
      if (oldItem.inventory_id) {
        const { data: inventoryItem, error: invError } = await supabase
          .from('inventory')
          .select('quantity')
          .eq('id', oldItem.inventory_id)
          .single()

        if (!invError && inventoryItem) {
          await supabase
            .from('inventory')
            .update({ quantity: inventoryItem.quantity + oldItem.quantity })
            .eq('id', oldItem.inventory_id)
        }
      }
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

    // 5. Insert new challan items and deduct inventory
    for (const item of newItems) {
      const { error: itemError } = await supabase
        .from('challan_items')
        .insert([{
          tenant_id: tenantId,
          challan_id: challanId,
          description: item.description,
          quantity: item.quantity,
          rate: item.rate,
          amount: item.amount,
          inventory_id: item.inventory_id || null
        }])

      if (itemError) {
        return { error: itemError.message }
      }

      // Deduct from inventory
      if (item.inventory_id) {
        const { data: inventoryItem, error: invFetchError } = await supabase
          .from('inventory')
          .select('quantity')
          .eq('id', item.inventory_id)
          .single()

        if (invFetchError) {
          return { error: 'Failed to fetch inventory: ' + invFetchError.message }
        }

        const newQuantity = inventoryItem.quantity - item.quantity
        if (newQuantity < 0) {
          return { error: `Insufficient stock for ${item.description}` }
        }

        const { error: invUpdateError } = await supabase
          .from('inventory')
          .update({ quantity: newQuantity })
          .eq('id', item.inventory_id)

        if (invUpdateError) {
          return { error: 'Failed to update inventory: ' + invUpdateError.message }
        }
      }
    }

    revalidatePath('/dashboard/challans')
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
  return { success: true }
}
