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

  if (!membership || (membership.role !== 'owner' && membership.role !== 'manager')) {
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
