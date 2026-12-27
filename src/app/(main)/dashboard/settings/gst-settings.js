'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateIgstSetting } from '@/app/actions/tenant'
import SettingsRow from './settings-row'
import { SwitchRow } from './switch'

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
    <SettingsRow>
      <SwitchRow
        title="Use IGST"
        hint="For customers in another state"
        more="Adds a choice of CGST + SGST or IGST on challans and quotations. IGST prints as one tax line."
        checked={enabled} onChange={toggle} disabled={saving}
      />
      {error && <p role="alert" className="status-bad">{error}</p>}
    </SettingsRow>
  )
}
