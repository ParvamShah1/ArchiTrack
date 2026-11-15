'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { setTenantFeatures } from '@/app/actions/admin'
import { FEATURES, cannotDisableReason, cannotEnableReason } from '@/lib/features'

// Super-admin switches for which sections this business can use. Saves on
// each flip; nothing is deleted when a section is switched off.
export default function FeaturesManager({ tenantId, initialDisabled = [] }) {
  const router = useRouter()
  const [disabled, setDisabled] = useState(initialDisabled)
  const [savingKey, setSavingKey] = useState(null)
  const [error, setError] = useState('')

  async function toggle(key) {
    const next = disabled.includes(key)
      ? disabled.filter(k => k !== key)
      : [...disabled, key]

    setSavingKey(key)
    setError('')
    const result = await setTenantFeatures(tenantId, next)
    setSavingKey(null)

    if (result?.error) {
      setError(result.error)
      return
    }
    setDisabled(next)
    router.refresh()
  }

  const offCount = disabled.length

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 mb-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold text-white">Features</h2>
        <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${
          offCount === 0 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'
        }`}>
          {offCount === 0 ? 'All on' : `${offCount} off`}
        </span>
      </div>
      <p className="text-sm text-[#C9C7C7] mt-1 max-w-2xl">
        Sections switched off disappear from this business&apos;s menu and can&apos;t be opened or used.
        No data is deleted — switching back on restores everything. Dashboard and Settings are always
        on; Customers can only be switched off after Challans and Sites.
      </p>

      {error && <p className="text-sm text-red-400 mt-3">Error: {error}</p>}

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
        {FEATURES.map(f => {
          const on = !disabled.includes(f.key)
          const saving = savingKey === f.key
          // Customers can only go off after Challans and Sites, and those
          // can't come back while Customers is off.
          const blocked = on ? cannotDisableReason(f.key, disabled) : cannotEnableReason(f.key, disabled)
          return (
            <button
              key={f.key}
              type="button"
              role="switch"
              aria-checked={on}
              onClick={() => toggle(f.key)}
              disabled={savingKey !== null || !!blocked}
              title={blocked || undefined}
              className={`flex items-center justify-between gap-4 min-h-[44px] p-4 rounded-xl border border-white/10 bg-white/[0.02] text-left transition-colors ${
                blocked ? 'cursor-not-allowed' : 'hover:bg-white/[0.05] disabled:cursor-wait'
              }`}
            >
              <span className="min-w-0">
                <span className={`block font-medium ${on ? 'text-white' : 'text-[#6B6B6B] line-through'}`}>{f.label}</span>
                <span className="block text-xs text-[#9A9898] mt-0.5">{f.description}</span>
                {blocked && <span className="block text-xs text-amber-400 mt-1">{blocked}</span>}
              </span>
              <span
                aria-hidden="true"
                className={`relative flex-shrink-0 w-11 h-6 rounded-full transition-colors ${
                  on ? 'bg-emerald-500' : 'bg-white/15'
                } ${saving || blocked ? 'opacity-50' : ''}`}
              >
                <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  on ? 'translate-x-5' : ''
                }`} />
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
