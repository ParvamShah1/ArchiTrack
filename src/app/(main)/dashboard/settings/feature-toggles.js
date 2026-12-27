'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateSignedChallanTracking, updateWalkinCustomerSaving, updateSalespersonsFeature, updatePendingReceiptHighlight } from '@/app/actions/tenant'
import { isFeatureEnabled } from '@/lib/features'
import SettingsRow from './settings-row'
import { SAVE_BUTTON } from './settings-view'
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
    <SettingsRow title="Extra features">
      <SwitchRow
        title="Track signed challan copies"
        more="Mark on each challan whether the signed copy has come back."
        checked={trackSigned} onChange={setTrackSigned} disabled={saving}
      />
      <SwitchRow
        title="Save walk-in customers"
        more="Each walk-in is saved under Customers, so repeat buyers are suggested next time. Walk-ins count as paid at the counter."
        checked={saveWalkins} onChange={setSaveWalkins} disabled={saving}
      />
      <SwitchRow
        title="Highlight receipts with pending payments"
        more="A red star on walk-in receipts in the challan list when less than the total was paid."
        checked={highlightPending} onChange={setHighlightPending} disabled={saving}
      />
      <SwitchRow
        title="Salespersons"
        hint="Choose a salesperson on each challan"
        more="Also on sites and quotations, with a Salespersons report and a salesperson list here in Settings."
        checked={useSalespersons} onChange={setUseSalespersons} disabled={saving}
      />

      {dirty && (
        <button type="button" onClick={handleSave} disabled={saving} className={SAVE_BUTTON}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      )}
    </SettingsRow>
  )
}
