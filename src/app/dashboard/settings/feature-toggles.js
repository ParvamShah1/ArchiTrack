'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateSignedChallanTracking, updateWalkinCustomerSaving, updateSalespersonsFeature, updatePendingReceiptHighlight } from '@/app/actions/tenant'
import { isFeatureEnabled } from '@/lib/features'
import SettingsRow from './settings-row'
import { SwitchRow } from './switch'

export default function FeatureToggles({ tenant }) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [trackSigned, setTrackSigned] = useState(tenant?.track_signed_challans === true)
  const [saveWalkins, setSaveWalkins] = useState(tenant?.save_walkin_customers === true)
  const [highlightPending, setHighlightPending] = useState(tenant?.highlight_pending_receipts === true)
  const salespersonsInitial = isFeatureEnabled(tenant, 'salespersons')
  const [useSalespersons, setUseSalespersons] = useState(salespersonsInitial)

  const trackSignedDirty = trackSigned !== (tenant?.track_signed_challans === true)
  const saveWalkinsDirty = saveWalkins !== (tenant?.save_walkin_customers === true)
  const highlightPendingDirty = highlightPending !== (tenant?.highlight_pending_receipts === true)
  const salespersonsDirty = useSalespersons !== salespersonsInitial
  const dirty = trackSignedDirty || saveWalkinsDirty || highlightPendingDirty || salespersonsDirty

  async function handleSave() {
    setSaving(true)
    const results = await Promise.all([
      trackSignedDirty ? updateSignedChallanTracking(trackSigned) : null,
      saveWalkinsDirty ? updateWalkinCustomerSaving(saveWalkins) : null,
      highlightPendingDirty ? updatePendingReceiptHighlight(highlightPending) : null,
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
      title="Extra features"
      hint="Extra tracking you can switch on for your business."
    >
      <div className="list-card">
        <SwitchRow
          title="Track signed challan copies"
          hint="Adds a &quot;Signed Copy&quot; status on each challan so you can mark whether the signed copy has been received back"
          checked={trackSigned} onChange={setTrackSigned} disabled={saving}
        />
        <SwitchRow
          title="Save walk-in customers"
          hint="Each walk-in receipt is saved under Customers, so repeat buyers show up as suggestions next time. Walk-ins are recorded as paid at the counter, so their balance stays at zero."
          checked={saveWalkins} onChange={setSaveWalkins} disabled={saving}
        />
        <SwitchRow
          title="Highlight receipts with pending payments"
          hint="Shows a red star on walk-in receipts in the Challans list when the amount paid is less than the total"
          checked={highlightPending} onChange={setHighlightPending} disabled={saving}
        />
        <SwitchRow
          title="Salespersons"
          hint="Keep a salesperson list, pick from it on sites, challans and quotations instead of typing, and see salesperson-wise sales. Adds a Salespersons page and a Salespersons tab here in Settings."
          checked={useSalespersons} onChange={setUseSalespersons} disabled={saving}
        />
      </div>

      {dirty && (
        <div className="mt-3 flex justify-end">
          <button onClick={handleSave} disabled={saving} className="btn btn-primary w-full md:w-auto">
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      )}
    </SettingsRow>
  )
}
