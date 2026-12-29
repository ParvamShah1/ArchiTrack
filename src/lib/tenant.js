'use server'

import { cookies } from 'next/headers'
import { cache } from 'react'
import { getCurrentMembership, TENANT_COOKIE } from '@/lib/request-context'

export const getTenantId = cache(async () => {
  const cookieStore = await cookies()
  return cookieStore.get(TENANT_COOKIE)?.value || null
})

// Comes with the membership read (lib/request-context.js), so it costs no
// database request of its own.
export const getTenant = cache(async function getTenant() {
  return (await getCurrentMembership())?.tenants || null
})

export async function setTenantCookie(tenantId) {
  const cookieStore = await cookies()
  cookieStore.set(TENANT_COOKIE, tenantId, {
    path: '/',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 365, // 1 year
  })
}

export async function clearTenantCookie() {
  const cookieStore = await cookies()
  cookieStore.delete(TENANT_COOKIE)
}
