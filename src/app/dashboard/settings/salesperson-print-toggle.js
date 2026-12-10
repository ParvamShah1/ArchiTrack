'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateReceiptDisplaySettings } from '@/app/actions/tenant'
import { UserCheck } from 'lucide-react'
import SettingsRow from './settings-row'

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
      <div className="flex items-center gap-4 py-4">
        <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-neutral-100 dark:bg-white/5 flex items-center justify-center text-neutral-600 dark:text-neutral-300">
          <UserCheck size={18} />
        </div>
        <div className="flex-1">
          <div className="font-medium text-neutral-900 dark:text-neutral-100">Show salesperson name on Challan</div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">Printed under the phone number when a salesperson is filled in. Also applies to walk-in receipts.</div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Show salesperson name on Challan"
          onClick={() => setOn(!on)}
          disabled={saving}
          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed after:absolute after:-inset-3 after:content-[''] ${
            on ? 'bg-brand' : 'bg-neutral-300 dark:bg-neutral-700'
          }`}
        >
          <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${on ? 'translate-x-6' : 'translate-x-1'}`} />
        </button>
      </div>

      {on !== saved && (
        <div className="mt-4 flex justify-end">
          <button
            onClick={handleSave}
            disabled={saving}
            className="w-full sm:w-auto px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      )}
    </SettingsRow>
  )
}
