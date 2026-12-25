'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateIgstSetting } from '@/app/actions/tenant'
import SettingsRow from './settings-row'
import { Switch } from './switch'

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
      <div className="list-card">
        <div className="row">
          <div className="flex-1 min-w-0 flex flex-col gap-px">
            <span className="row-title">Use IGST</span>
            <span className="row-sub">
              Adds a &quot;CGST + SGST / IGST&quot; choice on challans and quotations. Each bill uses one or the other; IGST prints as a single tax line.
            </span>
          </div>
          <Switch checked={enabled} onChange={toggle} disabled={saving} label="Enable IGST" />
        </div>
      </div>
      {error && <p role="alert" className="status-bad mt-2">{error}</p>}
    </SettingsRow>
  )
}
