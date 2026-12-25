'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateReceiptNotes } from '@/app/actions/tenant'
import SettingsRow from './settings-row'
import { SwitchRow } from './switch'

export default function ReceiptNotes({ tenant }) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)

  const initialNotes = tenant?.receipt_notes || ''
  const [notes, setNotes] = useState(initialNotes)
  const [challanFlag, setChallanFlag] = useState(tenant?.show_notes_on_challan !== false)
  const [walkinFlag, setWalkinFlag] = useState(tenant?.show_notes_on_walkin_receipt !== false)
  const [quotationFlag, setQuotationFlag] = useState(tenant?.show_notes_on_quotation !== false)

  const dirty =
    notes !== initialNotes ||
    challanFlag !== (tenant?.show_notes_on_challan !== false) ||
    walkinFlag !== (tenant?.show_notes_on_walkin_receipt !== false) ||
    quotationFlag !== (tenant?.show_notes_on_quotation !== false)

  async function handleSave() {
    setSaving(true)
    const result = await updateReceiptNotes({
      receipt_notes: notes,
      show_notes_on_challan: challanFlag,
      show_notes_on_walkin_receipt: walkinFlag,
      show_notes_on_quotation: quotationFlag,
    })
    if (result.error) {
      alert('Error: ' + result.error)
      setSaving(false)
    } else {
      setSaving(false)
      router.refresh()
    }
  }

  const rows = [
    {
      key: 'challan',
      label: 'Note on challans',
      checked: challanFlag,
      onChange: setChallanFlag,
    },
    {
      key: 'walkin',
      label: 'Note on walk-in receipts',
      checked: walkinFlag,
      onChange: setWalkinFlag,
    },
    {
      key: 'quotation',
      label: 'Note on quotations',
      checked: quotationFlag,
      onChange: setQuotationFlag,
    },
  ]

  return (
    <SettingsRow
      title="Notes at the bottom"
      hint="Printed at the bottom of your documents, e.g. terms, bank details or a thank-you line. Leave blank to print nothing."
    >
      <label htmlFor="receipt_notes" className="field-label">Your note</label>
      <textarea
        id="receipt_notes"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        disabled={saving}
        rows={4}
        placeholder="e.g. Goods once sold will not be taken back."
        className="field"
      />

      <div className="list-card mt-3">
        {rows.map(row => (
          <SwitchRow key={row.key} title={row.label} checked={row.checked} onChange={row.onChange} disabled={saving} />
        ))}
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
