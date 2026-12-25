'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateReceiptDisplaySettings } from '@/app/actions/tenant'
import SettingsRow from './settings-row'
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
    <SettingsRow
      title="Salesperson on challan"
      hint="Choose whether the salesperson's name is printed on challans and walk-in receipts."
    >
      <div className="list-card">
        <SwitchRow
          title="Print salesperson on challan"
          hint="Printed under the phone number when a salesperson is filled in. Also applies to walk-in receipts."
          checked={on} onChange={setOn} disabled={saving}
        />
      </div>

      {on !== saved && (
        <div className="mt-3 flex justify-end">
          <button onClick={handleSave} disabled={saving} className="btn btn-primary w-full md:w-auto">
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      )}
    </SettingsRow>
  )
}
