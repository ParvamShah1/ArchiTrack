'use server'

import { createClient } from '@/lib/supabase/server'
import { setTenantCookie, clearTenantCookie, getTenantId } from '@/lib/tenant'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'

export async function switchTenant(tenantId) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Verify user is a member of this tenant
  const { data: membership } = await supabase
    .from('tenant_members')
    .select('id')
    .eq('tenant_id', tenantId)
    .eq('user_id', user.id)
    .single()

  if (!membership) {
    throw new Error('Not a member of this tenant')
  }

  await setTenantCookie(tenantId)
  redirect('/dashboard')
}

export async function leaveTenant() {
  await clearTenantCookie()
  redirect('/select-tenant')
}

const HEX_RE = /^#([0-9a-f]{6})$/i

export async function updateBrandColor(brandColor, brandTextColor) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No active tenant' }

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not signed in' }

  // Only owners/managers can change branding
  const { data: membership } = await supabase
    .from('tenant_members')
    .select('role')
    .eq('tenant_id', tenantId)
    .eq('user_id', user.id)
    .single()

  if (!membership || membership.role !== 'owner') {
    return { error: 'Only owners or managers can change brand color' }
  }

  const normalized = (brandColor || '').trim().toLowerCase()
  if (!HEX_RE.test(normalized)) {
    return { error: 'Brand color must be a hex like #B01C1E' }
  }

  const update = { brand_color: normalized }
  if (brandTextColor === 'white' || brandTextColor === 'black') {
    update.brand_text_color = brandTextColor
  }

  const { error } = await supabase
    .from('tenants')
    .update(update)
    .eq('id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard', 'layout')
  return { success: true, brand_color: normalized, brand_text_color: update.brand_text_color }
}

export async function updateReceiptDisplaySettings(flags) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No active tenant' }

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not signed in' }

  const { data: membership } = await supabase
    .from('tenant_members')
    .select('role')
    .eq('tenant_id', tenantId)
    .eq('user_id', user.id)
    .single()

  if (!membership || membership.role !== 'owner') {
    return { error: 'Only owners or managers can change receipt settings' }
  }

  const update = {}
  if (typeof flags.show_header_on_challan === 'boolean') {
    update.show_header_on_challan = flags.show_header_on_challan
  }
  if (typeof flags.show_header_on_walkin_receipt === 'boolean') {
    update.show_header_on_walkin_receipt = flags.show_header_on_walkin_receipt
  }
  if (typeof flags.show_header_on_quotation === 'boolean') {
    update.show_header_on_quotation = flags.show_header_on_quotation
  }
  if (Object.keys(update).length === 0) return { error: 'No flags provided' }

  const { error } = await supabase
    .from('tenants')
    .update(update)
    .eq('id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/challans', 'layout')
  revalidatePath('/dashboard/quotations', 'layout')
  return { success: true }
}

export async function updateReceiptNotes(payload) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No active tenant' }

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not signed in' }

  const { data: membership } = await supabase
    .from('tenant_members')
    .select('role')
    .eq('tenant_id', tenantId)
    .eq('user_id', user.id)
    .single()

  if (!membership || membership.role !== 'owner') {
    return { error: 'Only owners can change receipt settings' }
  }

  const update = {}
  if (typeof payload.receipt_notes === 'string') {
    update.receipt_notes = payload.receipt_notes.trim() || null
  }
  if (typeof payload.show_notes_on_challan === 'boolean') {
    update.show_notes_on_challan = payload.show_notes_on_challan
  }
  if (typeof payload.show_notes_on_walkin_receipt === 'boolean') {
    update.show_notes_on_walkin_receipt = payload.show_notes_on_walkin_receipt
  }
  if (typeof payload.show_notes_on_quotation === 'boolean') {
    update.show_notes_on_quotation = payload.show_notes_on_quotation
  }
  if (Object.keys(update).length === 0) return { error: 'Nothing to update' }

  const { error } = await supabase
    .from('tenants')
    .update(update)
    .eq('id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/challans', 'layout')
  revalidatePath('/dashboard/quotations', 'layout')
  return { success: true }
}

export async function updateSignedChallanTracking(enabled) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No active tenant' }

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not signed in' }

  const { data: membership } = await supabase
    .from('tenant_members')
    .select('role')
    .eq('tenant_id', tenantId)
    .eq('user_id', user.id)
    .single()

  if (!membership || membership.role !== 'owner') {
    return { error: 'Only owners can change feature settings' }
  }

  if (typeof enabled !== 'boolean') return { error: 'Invalid value' }

  const { error } = await supabase
    .from('tenants')
    .update({ track_signed_challans: enabled })
    .eq('id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/challans', 'layout')
  return { success: true }
}
