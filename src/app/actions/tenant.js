'use server'

import { createClient } from '@/lib/supabase/server'
import { setTenantCookie, clearTenantCookie } from '@/lib/tenant'
import { redirect } from 'next/navigation'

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
