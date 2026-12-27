'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { switchTenant } from '@/app/actions/tenant'
import AuthShell from '@/app/(main)/login/auth-shell'

export default function SelectTenantPage() {
  const [tenants, setTenants] = useState([])
  const [loading, setLoading] = useState(true)
  // Account links here with ?here=<the open shop>, to mark it and to go back
  const [here, setHere] = useState(null)

  useEffect(() => {
    async function fetchTenants() {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data } = await supabase
        .from('tenant_members')
        .select('tenant_id, role, tenants(id, name, slug, brand_color)')
        .eq('user_id', user.id)

      setHere(new URLSearchParams(window.location.search).get('here'))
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
    <AuthShell title="Choose a shop" back={here ? '/dashboard/account' : undefined}>
      <div className="list-card">
        {tenants.map((membership) => (
          <button
            key={membership.tenant_id}
            onClick={() => switchTenant(membership.tenant_id)}
            className="row w-full text-left hover:opacity-80 transition-opacity"
          >
            <span className="flex-1 min-w-0 flex flex-col gap-px leading-[1.35]">
              <span className="row-title">{membership.tenants?.name}</span>
              <span className="row-sub">{membership.tenant_id === here ? 'You are here' : <span className="capitalize">{membership.role}</span>}</span>
            </span>
          </button>
        ))}
      </div>
    </AuthShell>
  )
}
