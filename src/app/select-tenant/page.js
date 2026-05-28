'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { switchTenant } from '@/app/actions/tenant'
import { ChevronRight } from 'lucide-react'
import Link from 'next/link'

const interStyle = { fontFamily: 'var(--font-inter), "Helvetica Neue", Helvetica, Arial, sans-serif' }
const headingStyle = { ...interStyle, letterSpacing: '-0.035em' }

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
      <div className="min-h-screen flex items-center justify-center bg-[#131315]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#DFFC7F]" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#131315] text-[#FAFAFA] flex flex-col" style={interStyle}>
      <div className="px-4 sm:px-6 lg:px-10 py-4 sm:py-6">
        <Link href="/" className="inline-flex items-center hover:opacity-80 transition-opacity">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/architrack-wordmark.png" alt="ArchiTrack" className="h-10 sm:h-12 w-auto" />
        </Link>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 sm:px-6 py-12 relative overflow-hidden">
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -z-0 w-[500px] h-[400px] rounded-full blur-[140px] opacity-15" style={{ background: '#DFFC7F' }} />

        <div className="relative w-full max-w-md">
          <div className="text-center mb-8">
            <h1 className="text-3xl sm:text-4xl font-bold mb-3" style={headingStyle}>Select business</h1>
            <p className="text-[#C9C7C7] text-sm">Choose which business to manage</p>
          </div>

          <div className="space-y-3">
            {tenants.map((membership) => (
              <button
                key={membership.tenant_id}
                onClick={() => switchTenant(membership.tenant_id)}
                className="w-full bg-white/[0.03] border border-white/10 rounded-2xl p-4 hover:border-[#DFFC7F]/40 hover:bg-white/[0.06] transition-all text-left flex items-center gap-4 group"
              >
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold text-lg flex-shrink-0"
                  style={{ backgroundColor: membership.tenants?.brand_color || '#B01C1E' }}
                >
                  {membership.tenants?.name?.charAt(0)?.toUpperCase() || '?'}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-[#FAFAFA] truncate" style={headingStyle}>{membership.tenants?.name}</p>
                  <p className="text-[11px] text-[#6B6B6B] uppercase tracking-wider mt-0.5">{membership.role}</p>
                </div>
                <ChevronRight size={18} className="text-[#6B6B6B] group-hover:text-[#DFFC7F] transition-colors" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
