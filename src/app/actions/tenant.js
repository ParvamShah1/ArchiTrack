'use server'

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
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

/**
 * Update the tenant's core business details (owner only).
 * These print on challans, quotations and PDFs, so the GSTIN is format-checked
 * — an invalid one would also break CGST/SGST vs IGST on tax invoices, which
 * derives the seller's state from it.
 */
export async function updateBusinessInfo(formData) {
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
    return { error: 'Only owners can change business information' }
  }

  const business_name = formData.get('business_name')?.trim()
  const tagline = formData.get('tagline')?.trim() || null
  const address = formData.get('address')?.trim() || null
  const phone = formData.get('phone')?.trim() || null
  const email = formData.get('email')?.trim() || null
  const gstin = formData.get('gstin')?.toUpperCase().trim() || null

  if (!business_name) return { error: 'Business name is required' }
  if (gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(gstin)) {
    return { error: 'Invalid GSTIN format (e.g. 27AAAAA0000A1Z5)' }
  }

  const update = { business_name, tagline, address, phone, email, gstin }

  // Optional logo replacement. Uploaded through the service client so the
  // storage path is set server-side; the old file is left in place (cheap, and
  // keeps previously generated PDFs that embedded it from breaking).
  const logoFile = formData.get('logo')
  if (logoFile && typeof logoFile === 'object' && logoFile.size > 0) {
    if (!String(logoFile.type || '').startsWith('image/')) {
      return { error: 'Logo must be an image file' }
    }
    if (logoFile.size > 2 * 1024 * 1024) {
      return { error: 'Logo must be under 2 MB' }
    }

    const service = createServiceClient()
    const ext = (logoFile.name?.split('.').pop() || 'png').toLowerCase()
    const filePath = `${tenantId}-${Date.now()}.${ext}`

    const { data: uploadData, error: uploadError } = await service
      .storage.from('logos')
      .upload(filePath, logoFile, { cacheControl: '3600', upsert: false })

    if (uploadError) return { error: `Logo upload failed: ${uploadError.message}` }

    const { data: urlData } = service.storage.from('logos').getPublicUrl(uploadData.path)
    update.logo_url = urlData.publicUrl
  } else if (formData.get('remove_logo') === 'true') {
    update.logo_url = null
  }

  const { error } = await supabase
    .from('tenants')
    .update(update)
    .eq('id', tenantId)

  if (error) return { error: error.message }

  // Business details appear in the dashboard layout and on every printed doc
  revalidatePath('/dashboard', 'layout')
  return { success: true }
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
  if (typeof flags.show_salesperson_on_challan === 'boolean') {
    update.show_salesperson_on_challan = flags.show_salesperson_on_challan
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

// Per-tenant opt-in: star partly paid walk-in receipts on the Challans page.
export async function updatePendingReceiptHighlight(enabled) {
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
    .update({ highlight_pending_receipts: enabled })
    .eq('id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/challans', 'layout')
  return { success: true }
}

// Per-tenant opt-in: Print and Download PDF give 2 copies of every challan.
export async function updateTwoChallanCopies(enabled) {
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
    .update({ print_two_challan_copies: enabled })
    .eq('id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/challans', 'layout')
  return { success: true }
}

// Per-tenant opt-in: link walk-in receipts to customer records (see
// lib/walkin-customers.js). Owner-only, like the other feature switches.
export async function updateWalkinCustomerSaving(enabled) {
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
    .update({ save_walkin_customers: enabled })
    .eq('id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/challans', 'layout')
  revalidatePath('/dashboard/customers')
  return { success: true }
}

// Salespersons feature (salesperson list, pick-from-list, statistics).
// Owner switches it on/off from Settings → Challans & Receipts → Optional
// features. Stored in tenants.enabled_features; a DB trigger ignores changes
// to that column from logged-in users, so after the owner check the update
// goes through the service role.
export async function updateSalespersonsFeature(enabled) {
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

  const service = createServiceClient()
  const { data: tenant, error: readError } = await service
    .from('tenants')
    .select('enabled_features')
    .eq('id', tenantId)
    .single()
  if (readError) return { error: readError.message }

  const current = Array.isArray(tenant.enabled_features) ? tenant.enabled_features : []
  const next = enabled
    ? [...new Set([...current, 'salespersons'])]
    : current.filter(k => k !== 'salespersons')

  const { error } = await service
    .from('tenants')
    .update({ enabled_features: next })
    .eq('id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard', 'layout')
  return { success: true }
}

// "Enable IGST" (Settings → Business): shows a CGST + SGST / IGST choice on
// challans and quotations, for businesses that sell inter-state. Owner only.
export async function updateIgstSetting(enabled) {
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
    return { error: 'Only owners can change business settings' }
  }

  if (typeof enabled !== 'boolean') return { error: 'Invalid value' }

  const { error } = await supabase
    .from('tenants')
    .update({ enable_igst: enabled })
    .eq('id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/challans', 'layout')
  revalidatePath('/dashboard/quotations', 'layout')
  return { success: true }
}
