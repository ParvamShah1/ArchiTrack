'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateReceiptNotes } from '@/app/actions/tenant'
import { FileText, Receipt, FileSpreadsheet } from 'lucide-react'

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
      icon: FileText,
      label: 'Show notes on Challan',
      checked: challanFlag,
      onChange: setChallanFlag,
    },
    {
      key: 'walkin',
      icon: Receipt,
      label: 'Show notes on Walk-in Receipt',
      checked: walkinFlag,
      onChange: setWalkinFlag,
    },
    {
      key: 'quotation',
      icon: FileSpreadsheet,
      label: 'Show notes on Quotation',
      checked: quotationFlag,
      onChange: setQuotationFlag,
    },
  ]

  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
      <div className="mb-5">
        <h2 className="text-xl font-bold text-brand">Document Notes</h2>
        <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
          A custom note printed at the bottom of your documents (e.g. terms, bank details, thank-you message).
          Leave blank to print nothing.
        </p>
      </div>

      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        disabled={saving}
        rows={4}
        placeholder="e.g. Goods once sold will not be taken back. Thank you for your business!"
        className="w-full rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-4 py-3 text-base sm:text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-brand/40 disabled:opacity-50"
      />

      <div className="mt-2 divide-y divide-neutral-200 dark:divide-neutral-800">
        {rows.map(row => {
          const Icon = row.icon
          return (
            <div key={row.key} className="flex items-center gap-4 py-4">
              <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-neutral-100 dark:bg-white/5 flex items-center justify-center text-neutral-600 dark:text-neutral-300">
                <Icon size={18} />
              </div>
              <div className="flex-1">
                <div className="font-medium text-neutral-900 dark:text-neutral-100">{row.label}</div>
              </div>
              <Toggle checked={row.checked} onChange={row.onChange} disabled={saving} />
            </div>
          )
        })}
      </div>

      {dirty && (
        <div className="mt-4 flex justify-end">
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      )}
    </div>
  )
}
