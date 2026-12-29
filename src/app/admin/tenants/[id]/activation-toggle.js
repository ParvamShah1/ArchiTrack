'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { setTenantActive } from '@/app/actions/admin'
import { Power, PowerOff } from 'lucide-react'

export default function ActivationToggle({ tenantId, tenantName, initialActive }) {
  const router = useRouter()
  const [isActive, setIsActive] = useState(initialActive !== false)
  const [saving, setSaving] = useState(false)

  async function handleToggle() {
    const next = !isActive

    const message = next
      ? `Reactivate "${tenantName}"? Its members will be able to sign in and use the app again.`
      : `Deactivate "${tenantName}"? Its members will be locked out and shown the "account is inactive" screen. No data is deleted, and reactivating restores full access.`

    if (!confirm(message)) return

    setSaving(true)
    const result = await setTenantActive(tenantId, next)
    setSaving(false)

    if (result.error) {
      alert('Error: ' + result.error)
      return
    }
    setIsActive(next)
    router.refresh()
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 mb-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-white">Account status</h2>
            <span
              className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                isActive
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-red-500/15 text-red-400'
              }`}
            >
              {isActive ? 'Active' : 'Inactive'}
            </span>
          </div>
          <p className="text-sm text-[#C9C7C7] mt-1 max-w-lg">
            {isActive
              ? 'Members can sign in and use the app normally.'
              : 'Members are locked out and see the "account is inactive" screen. Their data is untouched.'}
          </p>
        </div>

        <button
          onClick={handleToggle}
          disabled={saving}
          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
            isActive
              ? 'bg-red-500/15 text-red-400 hover:bg-red-500/25'
              : 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
          }`}
        >
          {isActive ? <PowerOff size={16} /> : <Power size={16} />}
          {saving ? 'Saving...' : isActive ? 'Deactivate' : 'Reactivate'}
        </button>
      </div>
    </div>
  )
}
