'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { setTenantModule } from '@/app/actions/admin'
import { Sparkles } from 'lucide-react'

// Paid modules a super-admin can grant. Keep in sync with MODULES in
// src/app/actions/modules.js
const PAID_MODULES = [
  {
    key: 'accounting',
    name: 'Accounting (GST)',
    description: 'Sales & purchase invoices, receipts, payments, credit/debit notes, e-way bills',
  },
]

export default function ModulesManager({ tenantId, initialModules = [] }) {
  const router = useRouter()
  const [saving, setSaving] = useState(null)

  const byKey = new Map(initialModules.map(m => [m.module, m]))

  async function toggle(moduleKey, enabled) {
    setSaving(moduleKey)
    const result = await setTenantModule(tenantId, moduleKey, { enabled })
    setSaving(null)
    if (result?.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  async function setExpiry(moduleKey, value) {
    setSaving(moduleKey)
    const current = byKey.get(moduleKey)
    const result = await setTenantModule(tenantId, moduleKey, {
      enabled: current?.enabled ?? true,
      expiresAt: value ? new Date(value + 'T23:59:59').toISOString() : null,
    })
    setSaving(null)
    if (result?.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  return (
    <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 mb-6">
      <div className="flex items-center gap-2 mb-1">
        <Sparkles size={16} className="text-brand" />
        <h2 className="font-semibold text-white">Paid Modules</h2>
      </div>
      <p className="text-sm text-[#C9C7C7] mb-4">
        Premium features. Only you can grant these — tenants cannot enable them themselves.
      </p>

      <div className="divide-y divide-white/10">
        {PAID_MODULES.map(mod => {
          const row = byKey.get(mod.key)
          const active = !!row?.enabled && (!row?.expires_at || new Date(row.expires_at) > new Date())
          const expiryValue = row?.expires_at ? new Date(row.expires_at).toISOString().slice(0, 10) : ''
          return (
            <div key={mod.key} className="py-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="font-medium text-white flex items-center gap-2">
                  {mod.name}
                  {active ? (
                    <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-green-500/15 text-green-400 border border-green-500/30">Active</span>
                  ) : (
                    <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/5 text-[#9A9A9A] border border-white/10">Off</span>
                  )}
                  {row?.expires_at && !active && (
                    <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30">Expired</span>
                  )}
                </div>
                <div className="text-xs text-[#9A9A9A] mt-0.5">{mod.description}</div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <label className="text-xs text-[#9A9A9A]">
                  Expires
                  <input
                    type="date"
                    value={expiryValue}
                    onChange={(e) => setExpiry(mod.key, e.target.value)}
                    disabled={saving === mod.key}
                    className="ml-2 px-2 py-1.5 bg-[#131315] border border-white/10 rounded-lg text-white text-sm disabled:opacity-50"
                  />
                </label>
                <button
                  onClick={() => toggle(mod.key, !active)}
                  disabled={saving === mod.key}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 ${
                    active
                      ? 'bg-white/5 text-white hover:bg-white/10 border border-white/10'
                      : 'bg-brand text-brand-contrast hover:bg-brand-dark'
                  }`}
                >
                  {saving === mod.key ? '...' : active ? 'Revoke' : 'Grant'}
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
