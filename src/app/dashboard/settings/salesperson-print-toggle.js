'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateReceiptDisplaySettings } from '@/app/actions/tenant'
import SettingsRow from './settings-row'
import { SAVE_BUTTON } from './settings-view'
import { SwitchRow } from './switch'

// Whether challans and walk-in receipts print "Salesperson: …" (when one is
// filled in). On unless the business switches it off.
export default function SalespersonPrintToggle({ tenant }) {
  const router = useRouter()
  const saved = tenant?.show_salesperson_on_challan !== false
  const [on, setOn] = useState(saved)
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    setSaving(true)
    const result = await updateReceiptDisplaySettings({ show_salesperson_on_challan: on })
    setSaving(false)
    if (result.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  return (
    <SettingsRow>
      <SwitchRow
        title="Print salesperson on challan"
        more="Under the phone number, when a salesperson is filled in. Also on walk-in receipts."
        checked={on} onChange={setOn} disabled={saving}
      />

      {on !== saved && (
        <button type="button" onClick={handleSave} disabled={saving} className={SAVE_BUTTON}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      )}
    </SettingsRow>
  )
}
