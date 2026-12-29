'use server'

import { cache } from 'react'
import { getCurrentMembership } from '@/lib/request-context'
import { redirect } from 'next/navigation'

// Module keys live in @/lib/modules (a 'use server' file may only export
// async functions, so constants can't live here).

// Modules the current tenant has, as a Set. Comes with the membership read
// (lib/request-context.js), so it costs no database request of its own.
export const getTenantModules = cache(async () => {
  const rows = (await getCurrentMembership())?.tenants?.tenant_modules || []
  const now = Date.now()
  return new Set(
    rows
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
