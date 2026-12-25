'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateReceiptDisplaySettings } from '@/app/actions/tenant'
import SettingsRow from './settings-row'
import { SwitchRow } from './switch'

export default function ReceiptHeaderToggles({ tenant }) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)

  const [challanFlag, setChallanFlag] = useState(tenant?.show_header_on_challan !== false)
  const [walkinFlag, setWalkinFlag] = useState(tenant?.show_header_on_walkin_receipt !== false)
  const [quotationFlag, setQuotationFlag] = useState(tenant?.show_header_on_quotation !== false)

  const dirty =
    challanFlag !== (tenant?.show_header_on_challan !== false) ||
    walkinFlag !== (tenant?.show_header_on_walkin_receipt !== false) ||
    quotationFlag !== (tenant?.show_header_on_quotation !== false)

  async function handleSave() {
    setSaving(true)
    const result = await updateReceiptDisplaySettings({
      show_header_on_challan: challanFlag,
      show_header_on_walkin_receipt: walkinFlag,
      show_header_on_quotation: quotationFlag,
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
      label: 'On challans',
      sublabel: 'Logo, name, address, phone, GSTIN, signature line',
      checked: challanFlag,
      onChange: setChallanFlag,
    },
    {
      key: 'walkin',
      label: 'On walk-in receipts',
      sublabel: 'Same header block as challan, controlled separately',
      checked: walkinFlag,
      onChange: setWalkinFlag,
    },
    {
      key: 'quotation',
      label: 'On quotations',
      sublabel: 'Logo, name, address, phone, GSTIN, signature line',
      checked: quotationFlag,
      onChange: setQuotationFlag,
    },
  ]

  return (
    <SettingsRow
      title="Business header on documents"
      hint="Choose which printed documents show your business name, address and logo at the top."
    >
      <div className="list-card">
        {rows.map(row => (
          <SwitchRow key={row.key} title={row.label} hint={row.sublabel} checked={row.checked} onChange={row.onChange} disabled={saving} />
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
