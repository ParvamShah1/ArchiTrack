'use server'

import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { redirect } from 'next/navigation'

// Module keys live in @/lib/modules (a 'use server' file may only export
// async functions, so constants can't live here).

// Modules the current tenant has, as a Set. Cached per request.
export const getTenantModules = cache(async () => {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return new Set()

  const { data, error } = await supabase
    .from('tenant_modules')
    .select('module, enabled, expires_at')
    .eq('tenant_id', tenantId)

  if (error) {
    console.error('Error fetching tenant modules:', error)
    return new Set()
  }

  const now = Date.now()
  return new Set(
    (data || [])
      .filter(m => m.enabled && (!m.expires_at || new Date(m.expires_at).getTime() > now))
      .map(m => m.module)
  )
})

export async function hasModule(module) {
  const modules = await getTenantModules()
  return modules.has(module)
}

// Guard for module-gated pages and server actions. Every accounting route and
// mutation must call this — hiding nav links is presentation, not security.
export async function requireModule(module) {
  if (!(await hasModule(module))) {
    redirect('/dashboard')
  }
}

// Non-redirecting variant for server actions (returns an error object instead)
export async function assertModule(module) {
  if (!(await hasModule(module))) {
    return { error: 'This feature is not enabled for your business' }
  }
  return null
}
