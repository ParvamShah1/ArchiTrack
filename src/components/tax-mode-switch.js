'use client'

// CGST + SGST (same state) vs IGST (inter-state) on a challan/quotation.
// Shown when the business turned on "Enable IGST" in Settings → Business.
const OPTIONS = [
  { value: 'split', label: 'CGST + SGST' },
  { value: 'igst', label: 'IGST' },
]

export default function TaxModeSwitch({ value, onChange }) {
  return (
    <div role="radiogroup" aria-label="GST type" className="flex flex-wrap gap-2">
      {OPTIONS.map(o => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`chip ${value === o.value ? 'chip-on' : ''}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
