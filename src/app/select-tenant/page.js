'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { switchTenant } from '@/app/actions/tenant'
import { ChevronRight } from 'lucide-react'
import AuthShell from '@/app/login/auth-shell'

export default function SelectTenantPage() {
  const [tenants, setTenants] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchTenants() {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data } = await supabase
        .from('tenant_members')
        .select('tenant_id, role, tenants(id, name, slug, brand_color)')
        .eq('user_id', user.id)

      setTenants(data || [])
      setLoading(false)
    }
    fetchTenants()
  }, [])

  if (loading) {
    return (
      <div className="min-h-dvh grid place-items-center bg-[#FCFCFA] dark:bg-[#131315]" role="status" aria-label="Loading">
        <div className="w-9 h-9 rounded-full border-[3px] border-neutral-200 dark:border-neutral-800 border-t-[#131315] dark:border-t-[#FAFAFA] animate-spin" />
      </div>
    )
  }

  return (
    <AuthShell title="Choose a shop">
      <div className="list-card">
        {tenants.map((membership) => (
          <button
            key={membership.tenant_id}
            onClick={() => switchTenant(membership.tenant_id)}
            className="row w-full text-left hover:opacity-80 transition-opacity"
          >
            <span
              className="w-3 h-3 shrink-0 rounded-full border border-neutral-200 dark:border-neutral-800"
              style={{ backgroundColor: membership.tenants?.brand_color || '#B01C1E' }}
              aria-hidden="true"
            />
            <span className="flex-1 min-w-0 flex flex-col gap-px">
              <span className="row-title">{membership.tenants?.name}</span>
              <span className="row-sub capitalize">{membership.role}</span>
            </span>
            <ChevronRight size={20} className="shrink-0 text-neutral-600 dark:text-neutral-400" />
          </button>
        ))}
      </div>
    </AuthShell>
  )
}
