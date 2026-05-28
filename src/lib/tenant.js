'use server'

import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { cache } from 'react'

const TENANT_COOKIE = 'x-tenant-id'

export const getTenantId = cache(async () => {
  const cookieStore = await cookies()
  return cookieStore.get(TENANT_COOKIE)?.value || null
})

export const getTenant = cache(async function getTenant() {
  const tenantId = await getTenantId()
  if (!tenantId) return null

  const supabase = await createClient()
  const { data } = await supabase
    .from('tenants')
    .select('*')
    .eq('id', tenantId)
    .single()

  return data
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
