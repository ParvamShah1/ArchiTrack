'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId, clearTenantCookie } from '@/lib/tenant'
import { getMemberships } from '@/lib/request-context'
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

// The signed-in user, from the verified login token (lib/request-context.js).
export const getUser = cache(async () => (await getMemberships()).user)

// True when the current user is a 'viewer' — viewers can create new records
// (except inventory) but cannot edit or delete anything that already exists.
// Use this server-side to reject edit/delete actions before any DB write.
export async function isViewer() {
  const role = await getUserRole()
  return role === 'viewer'
}

// Cached per-request. Derives from getDashboardContext (also cached) so the
// role + tenant membership is fetched in a single tenant_members query per
// request instead of getUserRole and getDashboardContext each issuing their own.
export const getUserRole = cache(async () => {
  const ctx = await getDashboardContext()
  return ctx?.role || null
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

// The parts of a business record the layout needs. It passes userTenants to the
// browser, so the full record (settings, GSTIN, …) stays out of it.
const LAYOUT_FIELDS = [
  'id', 'name', 'slug', 'business_name', 'logo_url', 'brand_color',
  'brand_text_color', 'is_active', 'disabled_features', 'enabled_features',
]
const layoutTenant = (t) => t && Object.fromEntries(LAYOUT_FIELDS.map(k => [k, t[k]]))

// User, role, access and businesses for the dashboard layout and the guards.
// One database read per page load or button press (lib/request-context.js).
export const getDashboardContext = cache(async () => {
  const { user, memberships } = await getMemberships()
  if (!user) return null

  const tenantId = await getTenantId()
  const userTenants = memberships.map(m => ({ ...m, tenants: layoutTenant(m.tenants) }))
  const current = userTenants.find(m => m.tenant_id === tenantId)

  return {
    user,
    role: current?.role || null,
    // Custom access set by the owner (lib/permissions.js); null = role defaults
    permissions: current?.permissions || null,
    tenant: current?.tenants || null,
    userTenants,
  }
})
