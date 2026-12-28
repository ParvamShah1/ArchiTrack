'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateSignedChallanTracking, updateWalkinCustomerSaving, updateSalespersonsFeature, updatePendingReceiptHighlight, updateTwoChallanCopies } from '@/app/actions/tenant'
import { isFeatureEnabled } from '@/lib/features'
import { Copy, FileCheck, UserPlus, UserCheck, Star } from 'lucide-react'
import SettingsRow from './settings-row'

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
  const [saveWalkins, setSaveWalkins] = useState(tenant?.save_walkin_customers === true)
  const [highlightPending, setHighlightPending] = useState(tenant?.highlight_pending_receipts === true)
  const [twoCopies, setTwoCopies] = useState(tenant?.print_two_challan_copies === true)
  const salespersonsInitial = isFeatureEnabled(tenant, 'salespersons')
  const [useSalespersons, setUseSalespersons] = useState(salespersonsInitial)

  const trackSignedDirty = trackSigned !== (tenant?.track_signed_challans === true)
  const saveWalkinsDirty = saveWalkins !== (tenant?.save_walkin_customers === true)
  const highlightPendingDirty = highlightPending !== (tenant?.highlight_pending_receipts === true)
  const twoCopiesDirty = twoCopies !== (tenant?.print_two_challan_copies === true)
  const salespersonsDirty = useSalespersons !== salespersonsInitial
  const dirty = trackSignedDirty || saveWalkinsDirty || highlightPendingDirty || twoCopiesDirty || salespersonsDirty

  async function handleSave() {
    setSaving(true)
    const results = await Promise.all([
      trackSignedDirty ? updateSignedChallanTracking(trackSigned) : null,
      saveWalkinsDirty ? updateWalkinCustomerSaving(saveWalkins) : null,
      highlightPendingDirty ? updatePendingReceiptHighlight(highlightPending) : null,
      twoCopiesDirty ? updateTwoChallanCopies(twoCopies) : null,
      salespersonsDirty ? updateSalespersonsFeature(useSalespersons) : null,
    ])
    setSaving(false)
    const failed = results.find(r => r?.error)
    if (failed) {
      alert('Error: ' + failed.error)
    } else {
      router.refresh()
    }
  }

  return (
    <SettingsRow
      title="Optional features"
      hint="Extra tracking you can switch on for your business."
    >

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

      <div className="flex items-center gap-4 py-4 border-t border-neutral-200 dark:border-neutral-800">
        <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-neutral-100 dark:bg-white/5 flex items-center justify-center text-neutral-600 dark:text-neutral-300">
          <Copy size={18} />
        </div>
        <div className="flex-1">
          <div className="font-medium text-neutral-900 dark:text-neutral-100">Print 2 copies of every challan</div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Print and Download PDF always give two copies. Walk-in receipts and WhatsApp sharing stay at one.
          </div>
        </div>
        <Toggle checked={twoCopies} onChange={setTwoCopies} disabled={saving} />
      </div>

      <div className="flex items-center gap-4 py-4 border-t border-neutral-200 dark:border-neutral-800">
        <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-neutral-100 dark:bg-white/5 flex items-center justify-center text-neutral-600 dark:text-neutral-300">
          <UserPlus size={18} />
        </div>
        <div className="flex-1">
          <div className="font-medium text-neutral-900 dark:text-neutral-100">Save walk-in customers</div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Each walk-in receipt is saved under Customers, so repeat buyers show up as suggestions next time. Walk-ins are recorded as paid at the counter, so their balance stays at zero.
          </div>
        </div>
        <Toggle checked={saveWalkins} onChange={setSaveWalkins} disabled={saving} />
      </div>

      <div className="flex items-center gap-4 py-4 border-t border-neutral-200 dark:border-neutral-800">
        <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-neutral-100 dark:bg-white/5 flex items-center justify-center text-neutral-600 dark:text-neutral-300">
          <Star size={18} />
        </div>
        <div className="flex-1">
          <div className="font-medium text-neutral-900 dark:text-neutral-100">Highlight receipts with pending payments</div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Shows a red star on walk-in receipts in the Challans list when the amount paid is less than the total
          </div>
        </div>
        <Toggle checked={highlightPending} onChange={setHighlightPending} disabled={saving} />
      </div>

      <div className="flex items-center gap-4 py-4 border-t border-neutral-200 dark:border-neutral-800">
        <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-neutral-100 dark:bg-white/5 flex items-center justify-center text-neutral-600 dark:text-neutral-300">
          <UserCheck size={18} />
        </div>
        <div className="flex-1">
          <div className="font-medium text-neutral-900 dark:text-neutral-100">Salespersons</div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Keep a salesperson list, pick from it on sites, challans and quotations instead of typing, and see salesperson-wise sales. Adds a Salespersons page and a Salespersons tab here in Settings.
          </div>
        </div>
        <Toggle checked={useSalespersons} onChange={setUseSalespersons} disabled={saving} />
      </div>

      {dirty && (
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
