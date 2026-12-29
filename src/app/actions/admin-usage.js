'use server'

import { createServiceClient } from '@/lib/supabase/service'
import { isSuperAdmin } from '@/app/actions/admin'

/** Usage counts for every business (Admin → Usage). Reads only. */
export async function getTenantUsage() {
  if (!(await isSuperAdmin())) return { error: 'Unauthorized' }
  const { data, error } = await createServiceClient().rpc('admin_tenant_usage')
  if (error) {
    console.error('getTenantUsage error:', error.message)
    return { error: 'Could not load usage. Reload the page to try again.' }
  }
  return { success: true, data: data || [] }
}
