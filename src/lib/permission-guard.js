// Server-side enforcement of per-staff access (lib/permissions.js).
// Not a 'use server' file: helpers for pages, layouts and actions.

import { cache } from 'react'
import { redirect } from 'next/navigation'
import { getDashboardContext } from '@/app/actions/auth'
import { resolvePermissions, permissionLabel } from '@/lib/permissions'

/** The current member's full { key: boolean } map (one membership read per request). */
export const getPermissions = cache(async () => {
  const ctx = await getDashboardContext()
  return resolvePermissions(ctx?.role || null, ctx?.permissions || null)
})

export async function can(key) {
  return !!(await getPermissions())[key]
}

/**
 * For server actions: an error message if the current member may not do
 * `key`, otherwise null.
 *   const denied = await permissionError('challans.edit'); if (denied) return { error: denied }
 */
export async function permissionError(key) {
  if (await can(key)) return null
  return `You don't have access to: ${permissionLabel(key).toLowerCase()}. Ask the business owner to allow it in Settings → Team.`
}

/** For pages and section layouts: sends the member away if they may not do `key`. */
export async function requirePermissionPage(key, to = '/dashboard') {
  if (!(await can(key))) redirect(to)
}
