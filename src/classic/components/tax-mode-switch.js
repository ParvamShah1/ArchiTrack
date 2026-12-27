'use client'

// CGST + SGST (same state) vs IGST (inter-state) on a challan/quotation.
// Shown when the business turned on "Enable IGST" in Settings → Business.
const OPTIONS = [
  { value: 'split', label: 'CGST + SGST' },
  { value: 'igst', label: 'IGST' },
]

export default function TaxModeSwitch({ value, onChange }) {
  return (
    <div role="radiogroup" aria-label="GST type" className="inline-flex rounded-lg border border-neutral-300 dark:border-neutral-700 overflow-hidden">
      {OPTIONS.map(o => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`px-3 min-h-[36px] text-sm font-medium transition-colors ${
            value === o.value
              ? 'bg-brand text-brand-contrast'
              : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
