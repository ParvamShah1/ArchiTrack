'use client'

import SearchableSelect from '@/components/searchable-select'

// More creditors than this and the chips give way to a search box
const MAX_CHIPS = 24

/** Pick one supplier. `noneLabel` adds a "no supplier" choice (value ''). */
export default function SupplierChoice({ creditors, value, onChange, noneLabel }) {
  const chip = (id, label) => (
    <button key={id || 'none'} type="button" onClick={() => onChange(id)} aria-pressed={value === id} className="chip max-w-full">
      <span className="truncate">{label}</span>
    </button>
  )
  const few = creditors.length <= MAX_CHIPS
  return (
    <div>
      <span className="section-title block mb-2.5">Supplier</span>
      {(few || noneLabel) && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Supplier">
          {noneLabel && chip('', noneLabel)}
          {few && creditors.map(c => chip(c.id, c.name))}
        </div>
      )}
      {!few && (
        <div className={noneLabel ? 'mt-2.5' : ''}>
          <SearchableSelect
            options={creditors.map(c => ({ value: c.id, label: c.name }))}
            value={value}
            onChange={onChange}
            placeholder="Choose a supplier…"
          />
        </div>
      )}
    </div>
  )
}
