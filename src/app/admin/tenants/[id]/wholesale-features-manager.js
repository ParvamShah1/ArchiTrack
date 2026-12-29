'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { setTenantOptionalFeature } from '@/app/actions/admin'
import { ADMIN_OPTIONAL_FEATURES } from '@/lib/features'

// Super-admin switches for extras only some clients get (wholesale). Off by
// default for every business; the business itself can't turn these on.
export default function WholesaleFeaturesManager({ tenantId, initialEnabled = [] }) {
  const router = useRouter()
  const [enabled, setEnabled] = useState(initialEnabled)
  const [savingKey, setSavingKey] = useState(null)
  const [error, setError] = useState('')

  const features = ADMIN_OPTIONAL_FEATURES
  const onCount = features.filter(f => enabled.includes(f.key)).length

  async function setOne(key, on) {
    const result = await setTenantOptionalFeature(tenantId, key, on)
    if (result?.error) throw new Error(result.error)
    setEnabled(prev => (on ? [...new Set([...prev, key])] : prev.filter(k => k !== key)))
  }

  async function toggle(key) {
    setSavingKey(key)
    setError('')
    try {
      await setOne(key, !enabled.includes(key))
      router.refresh()
    } catch (e) {
      setError(e.message)
    }
    setSavingKey(null)
  }

  async function turnAllOn() {
    setSavingKey('all')
    setError('')
    try {
      for (const f of features) {
        if (!enabled.includes(f.key)) await setOne(f.key, true)
      }
      router.refresh()
    } catch (e) {
      setError(e.message)
    }
    setSavingKey(null)
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 mb-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold text-white">Wholesale features</h2>
        <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${
          onCount > 0 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/10 text-[#C9C7C7]'
        }`}>
          {onCount > 0 ? `${onCount} on` : 'Off'}
        </span>
        {onCount < features.length && (
          <button
            type="button"
            onClick={turnAllOn}
            disabled={savingKey !== null}
            className="ml-auto text-sm px-3 min-h-[36px] rounded-lg border border-white/15 text-white hover:bg-white/[0.06] disabled:opacity-50"
          >
            {savingKey === 'all' ? 'Turning on…' : 'Turn on all wholesale features'}
          </button>
        )}
      </div>
      <p className="text-sm text-[#C9C7C7] mt-1 max-w-2xl">
        Extra features for wholesale clients. Off for every business unless switched on here; the
        business can&apos;t turn them on itself. Switching off hides them again — nothing is deleted.
      </p>

      {error && <p className="text-sm text-red-400 mt-3">Error: {error}</p>}

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
        {features.map(f => {
          const on = enabled.includes(f.key)
          const saving = savingKey === f.key || savingKey === 'all'
          return (
            <button
              key={f.key}
              type="button"
              role="switch"
              aria-checked={on}
              onClick={() => toggle(f.key)}
              disabled={savingKey !== null}
              className="flex items-center justify-between gap-4 min-h-[44px] p-4 rounded-xl border border-white/10 bg-white/[0.02] text-left transition-colors hover:bg-white/[0.05] disabled:cursor-wait"
            >
              <span className="min-w-0">
                <span className={`block font-medium ${on ? 'text-white' : 'text-[#9A9898]'}`}>{f.label}</span>
                <span className="block text-xs text-[#9A9898] mt-0.5">{f.description}</span>
              </span>
              <span
                aria-hidden="true"
                className={`relative flex-shrink-0 w-11 h-6 rounded-full transition-colors ${
                  on ? 'bg-emerald-500' : 'bg-white/15'
                } ${saving ? 'opacity-50' : ''}`}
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
