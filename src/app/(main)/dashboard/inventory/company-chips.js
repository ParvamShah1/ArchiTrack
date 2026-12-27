'use client'

import { useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import SearchableSelect from '@/components/searchable-select'

// More companies than this: a "Find" box on a phone, a list you can search on a computer
const MAX_CHIPS = 12

/**
 * Pick one company. Phone: one line of chips that scrolls sideways, opened at
 * the chosen one. Computer: chips, or a searchable list when there are many.
 * `companies`: [{ id, name, hint }]; `hint` is a lighter word after the name.
 */
export default function CompanyChips({ companies, value, onChange, labelClassName = 'section-title mb-2.5', selectClassName = '' }) {
  const [finding, setFinding] = useState(false)
  const [query, setQuery] = useState('')
  const row = useRef(null)
  const many = companies.length > MAX_CHIPS

  // Bring the chosen chip into view when it is outside the line
  useEffect(() => {
    const el = row.current
    const on = el?.querySelector('[aria-pressed="true"]')
    if (!on) return
    const box = el.getBoundingClientRect()
    const chip = on.getBoundingClientRect()
    if (chip.left < box.left || chip.right > box.right) {
      el.scrollLeft += chip.left - box.left - (box.width - chip.width) / 2
    }
  }, [value, finding])

  const words = finding ? query.trim().toLowerCase().split(/\s+/).filter(Boolean) : []
  const shown = companies.filter(c => words.every(w => `${c.name} ${c.hint || ''}`.toLowerCase().includes(w)))

  return (
    <div className="min-w-0">
      <div className={`flex items-center justify-between gap-3 ${labelClassName}`}>
        <span>Company</span>
        {many && (
          <button
            type="button"
            onClick={() => { setFinding(f => !f); setQuery('') }}
            aria-expanded={finding}
            aria-label={finding ? 'Close company search' : 'Find a company'}
            className="link -my-3 min-h-[44px] pl-4 md:hidden"
          >
            {finding ? 'Done' : 'Find'}
          </button>
        )}
      </div>
      {many && finding && (
        <label className="search mb-2.5 md:hidden">
          <Search size={21} strokeWidth={1.8} />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }}
            placeholder="Search company"
            aria-label="Search company"
          />
        </label>
      )}
      <div ref={row} className={`chips-scroll ${many ? 'md:hidden' : ''}`}>
        {shown.map(c => (
          <button key={c.id} type="button" onClick={() => onChange(c.id)} aria-pressed={c.id === value} className="chip shrink-0">
            {c.name}{c.hint && <span className="font-normal">{c.hint}</span>}
          </button>
        ))}
        {shown.length === 0 && <p className="muted py-2.5">No companies match.</p>}
      </div>
      {many && (
        <div className={`hidden md:block ${selectClassName}`}>
          <SearchableSelect
            value={value || ''}
            onChange={(id) => { if (id) onChange(id) }}
            options={companies.map(c => ({ value: c.id, label: c.hint ? `${c.name} (${c.hint})` : c.name }))}
            placeholder="Choose a company"
            searchInPanel
          />
        </div>
      )}
    </div>
  )
}
