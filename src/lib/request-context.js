// The signed-in user's memberships (role, access) with each business's full
// record — read from the database ONCE per page load and once per button press.
// Not a 'use server' file: getTenant(), getUserRole(), getDashboardContext()
// and the feature/permission guards are all answered from here.

import { cookies, headers } from 'next/headers'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'

export const TENANT_COOKIE = 'x-tenant-id'

async function load() {
  const supabase = await createClient()
  // Verifies the JWT locally (asymmetric keys), no round-trip to the Auth
  // server. Middleware refreshes the token before this runs.
  const { data: auth } = await supabase.auth.getClaims()
  const claims = auth?.claims
  if (!claims?.sub) return { user: null, memberships: [], error: null }

  // RLS only lets members read a business, so its record can come along with
  // the membership: same rows as reading `tenants` separately. So can its paid
  // modules (actions/modules.js).
  const { data, error } = await supabase
    .from('tenant_members')
    .select('tenant_id, role, permissions, tenants(*, tenant_modules(module, enabled, expires_at))')
    .eq('user_id', claims.sub)

  return { user: { id: claims.sub, email: claims.email }, memberships: data || [], error }
}

// While a page renders, React's cache() keeps the answer for that render.
const loadForRender = cache(load)

// cache() does nothing inside a server action, so every check there used to
// read again. Actions keep the answer here instead, tied to the headers object
// of that one HTTP request: another request (or user) never sees it, and it is
// dropped with the request.
const perAction = new WeakMap()

// Same object twice = cache() is active = a page is rendering.
const probe = cache(() => ({}))
const isRendering = () => probe() === probe()

export async function getMemberships() {
  // The page render that follows an action reads again on purpose: the action
  // may just have changed the business's settings or someone's access.
  if (isRendering()) return loadForRender()

  const request = await headers()
  let pending = perAction.get(request)
  if (!pending) {
    pending = load()
    perAction.set(request, pending)
    // Don't hold on to a failed read — let the next check try again
    const forget = () => { if (perAction.get(request) === pending) perAction.delete(request) }
    pending.then(r => { if (r.error) forget() }, forget)
  }
  return pending
}

/** The current business's membership row (role, permissions, tenants), or null. */
export async function getCurrentMembership() {
  const tenantId = (await cookies()).get(TENANT_COOKIE)?.value
  if (!tenantId) return null
  const { memberships } = await getMemberships()
  return memberships.find(m => m.tenant_id === tenantId) || null
}
