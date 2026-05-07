'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { switchTenant } from '@/app/actions/tenant'
import { Building2 } from 'lucide-react'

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
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand" />
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-50">
      <div className="w-full max-w-md px-6">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold tracking-tight mb-2">Select Business</h1>
          <p className="text-neutral-600 text-sm">Choose which business to manage</p>
        </div>

        <div className="space-y-3">
          {tenants.map((membership) => (
            <button
              key={membership.tenant_id}
              onClick={() => switchTenant(membership.tenant_id)}
              className="w-full bg-white border border-neutral-200 rounded-xl p-4 hover:border-brand hover:shadow-sm transition-all text-left flex items-center gap-4"
            >
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-lg"
                style={{ backgroundColor: membership.tenants?.brand_color || '#B01C1E' }}
              >
                {membership.tenants?.name?.charAt(0) || '?'}
              </div>
              <div className="flex-1">
                <p className="font-semibold">{membership.tenants?.name}</p>
                <p className="text-xs text-neutral-500 uppercase">{membership.role}</p>
              </div>
              <Building2 size={20} className="text-neutral-400" />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
