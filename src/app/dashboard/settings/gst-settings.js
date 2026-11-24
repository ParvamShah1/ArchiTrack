'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateIgstSetting } from '@/app/actions/tenant'
import SettingsRow from './settings-row'

// Settings → Business → GST. "Enable IGST" adds a CGST + SGST / IGST choice
// to challans and quotations (IGST for customers in another state).
export default function GstSettings({ tenant }) {
  const router = useRouter()
  const [enabled, setEnabled] = useState(tenant?.enable_igst === true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function toggle() {
    const next = !enabled
    setSaving(true)
    setError('')
    const result = await updateIgstSetting(next)
    setSaving(false)
    if (result?.error) return setError(result.error)
    setEnabled(next)
    router.refresh()
  }

  return (
    <SettingsRow
      title="GST"
      hint="For customers in another state, bills use IGST instead of CGST + SGST."
    >
      <div className="flex items-center gap-4">
        <div className="flex-1">
          <div className="font-medium text-neutral-900 dark:text-neutral-100">Enable IGST</div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Adds a &quot;CGST + SGST / IGST&quot; choice on challans and quotations. Each bill uses one or the other; IGST prints as a single tax line.
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Enable IGST"
          onClick={toggle}
          disabled={saving}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors disabled:opacity-50 after:absolute after:-inset-3 after:content-[''] ${
            enabled ? 'bg-brand' : 'bg-neutral-300 dark:bg-neutral-700'
          }`}
        >
          <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${enabled ? 'translate-x-6' : 'translate-x-1'}`} />
        </button>
      </div>
      {error && <p className="text-sm text-red-600 dark:text-red-400 mt-2">{error}</p>}
    </SettingsRow>
  )
}
