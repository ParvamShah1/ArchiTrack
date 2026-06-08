'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId, clearTenantCookie } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { cache } from 'react'

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  await clearTenantCookie()
  revalidatePath('/', 'layout')
  redirect('/login')
}

// Cached per-request — deduplicates multiple getUser() calls in the same render
export const getUser = cache(async () => {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user
})

// True when the current user is a 'viewer' — viewers can create new records
// (except inventory) but cannot edit or delete anything that already exists.
// Use this server-side to reject edit/delete actions before any DB write.
export async function isViewer() {
  const role = await getUserRole()
  return role === 'viewer'
}

// Cached per-request
export const getUserRole = cache(async () => {
  const supabase = await createClient()
  const user = await getUser()
  if (!user) return null

  const tenantId = await getTenantId()
  if (!tenantId) return null

  const { data } = await supabase
    .from('tenant_members')
    .select('role')
    .eq('tenant_id', tenantId)
    .eq('user_id', user.id)
    .single()

  return data?.role || null
})

// Cached per-request
export const getUserTenants = cache(async () => {
  const supabase = await createClient()
  const user = await getUser()
  if (!user) return []

  const { data } = await supabase
    .from('tenant_members')
    .select('tenant_id, role, tenants(id, name, slug, logo_url, brand_color)')
    .eq('user_id', user.id)

  return data || []
})

// Combined fetch for dashboard layout — one Supabase client, fewer roundtrips
export const getDashboardContext = cache(async () => {
  const supabase = await createClient()
  const user = await getUser()
  if (!user) return null

  const tenantId = await getTenantId()

  // Single query: get this user's membership with tenant info
  const { data: memberships } = await supabase
    .from('tenant_members')
    .select('tenant_id, role, tenants(id, name, slug, business_name, logo_url, brand_color, brand_text_color)')
    .eq('user_id', user.id)

  const allTenants = memberships || []
  const currentMembership = allTenants.find(m => m.tenant_id === tenantId)

  return {
    user,
    role: currentMembership?.role || null,
    tenant: currentMembership?.tenants || null,
    userTenants: allTenants,
  }
})
