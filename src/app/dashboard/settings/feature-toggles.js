'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateSignedChallanTracking } from '@/app/actions/tenant'
import { FileCheck } from 'lucide-react'

function Toggle({ checked, onChange, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      disabled={disabled}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed after:absolute after:-inset-3 after:content-[''] ${
        checked ? 'bg-brand' : 'bg-neutral-300 dark:bg-neutral-700'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  )
}

export default function FeatureToggles({ tenant }) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [trackSigned, setTrackSigned] = useState(tenant?.track_signed_challans === true)

  const dirty = trackSigned !== (tenant?.track_signed_challans === true)

  async function handleSave() {
    setSaving(true)
    const result = await updateSignedChallanTracking(trackSigned)
    setSaving(false)
    if (result.error) {
      alert('Error: ' + result.error)
    } else {
      router.refresh()
    }
  }

  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
      <div className="mb-5">
        <h2 className="text-xl font-bold text-brand">Features</h2>
        <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
          Optional features you can enable for your business.
        </p>
      </div>

      <div className="flex items-center gap-4 py-4">
        <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-neutral-100 dark:bg-white/5 flex items-center justify-center text-neutral-600 dark:text-neutral-300">
          <FileCheck size={18} />
        </div>
        <div className="flex-1">
          <div className="font-medium text-neutral-900 dark:text-neutral-100">Track signed challan copies</div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Adds a &quot;Signed Copy&quot; status on each challan so you can mark whether the signed copy has been received back
          </div>
        </div>
        <Toggle checked={trackSigned} onChange={setTrackSigned} disabled={saving} />
      </div>

      {dirty && (
        <div className="mt-4 flex justify-end">
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      )}
    </div>
  )
}
