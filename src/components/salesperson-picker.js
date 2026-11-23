'use client'

import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { createSalesperson } from '@/app/actions/salespersons'

// Pick up to two salespersons from the business's list (feature
// 'salespersons'). Replaces the free-text salesperson box when the feature is
// on. Works controlled (value + onChange, for the challan/quotation forms) or
// uncontrolled (defaultValue, for plain server-action forms); either way it
// renders hidden `salesperson_ids` inputs so FormData picks the ids up.
// Owners can add a new salesperson right from the dropdown.

const MAX = 2
const ADD_NEW = '__add_new__'

const selectClass = 'w-full px-4 py-3 text-base sm:text-sm bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand'

export default function SalespersonPicker({
  salespersons = [],
  value,
  defaultValue = [],
  onChange,
  canAdd = false,
  name = 'salesperson_ids',
  label = 'Salesperson',
  // Old typed name on a record that isn't linked yet (e.g. "CN"). Kept and
  // sent back as `salesperson_legacy` unless someone is picked or it's removed.
  legacyText,
  onLegacyChange,
}) {
  const [list, setList] = useState(salespersons)
  const [innerValue, setInnerValue] = useState(defaultValue)
  const ids = (value !== undefined ? value : innerValue) || []
  const [showSecond, setShowSecond] = useState(ids.length > 1)
  const [adding, setAdding] = useState(null) // slot index being added, or null
  const [newName, setNewName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [innerLegacy, setInnerLegacy] = useState(legacyText || '')
  const legacy = onLegacyChange ? (legacyText || '') : innerLegacy
  function clearLegacy() {
    if (onLegacyChange) onLegacyChange('')
    else setInnerLegacy('')
  }

  function setIds(next) {
    const clean = [...new Set(next.filter(Boolean))].slice(0, MAX)
    if (onChange) onChange(clean)
    else setInnerValue(clean)
  }

  function setSlot(slot, id) {
    const next = [...ids]
    if (id) next[slot] = id
    else next.splice(slot, 1)
    setIds(next)
  }

  function handleSelect(slot, v) {
    setError('')
    if (v === ADD_NEW) {
      setAdding(slot)
      setNewName('')
      return
    }
    setSlot(slot, v)
  }

  async function handleAdd() {
    if (!newName.trim()) return
    setSaving(true)
    setError('')
    const result = await createSalesperson(newName)
    setSaving(false)
    if (result?.error) {
      setError(result.error)
      return
    }
    setList(prev => [...prev, result.data].sort((a, b) => a.name.localeCompare(b.name)))
    const slot = adding
    setAdding(null)
    setNewName('')
    setSlot(slot, result.data.id)
  }

  // Inactive salespersons stay visible only where they're already picked
  const optionsFor = (slot) => list.filter(s =>
    (s.is_active !== false || ids[slot] === s.id) && !ids.some((id, i) => i !== slot && id === s.id)
  )

  function renderSlot(slot) {
    if (adding === slot) {
      return (
        <div className="flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAdd() } }}
            placeholder="New salesperson name"
            autoFocus
            className={selectClass}
          />
          <button type="button" onClick={handleAdd} disabled={saving || !newName.trim()}
            className="px-4 min-h-[44px] bg-brand text-brand-contrast rounded-xl font-medium text-sm disabled:opacity-50">
            {saving ? 'Adding…' : 'Add'}
          </button>
          <button type="button" onClick={() => setAdding(null)} aria-label="Cancel"
            className="inline-flex items-center justify-center w-11 h-11 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-xl">
            <X size={18} />
          </button>
        </div>
      )
    }
    return (
      <div className="flex gap-2">
        <select
          value={ids[slot] || ''}
          onChange={(e) => handleSelect(slot, e.target.value)}
          aria-label={slot === 0 ? label : `Second ${label.toLowerCase()}`}
          className={selectClass}
        >
          <option value="">{slot === 0 ? '— No salesperson —' : '— Pick second salesperson —'}</option>
          {optionsFor(slot).map(s => (
            <option key={s.id} value={s.id}>{s.name}{s.is_active === false ? ' (inactive)' : ''}</option>
          ))}
          {canAdd && <option value={ADD_NEW}>+ Add new salesperson…</option>}
        </select>
        {slot === 1 && (
          <button type="button" onClick={() => { setSlot(1, ''); setShowSecond(false) }} aria-label="Remove second salesperson"
            className="inline-flex items-center justify-center w-11 h-11 flex-shrink-0 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-xl">
            <X size={18} />
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {ids.map(id => <input key={id} type="hidden" name={name} value={id} />)}
      {ids.length === 0 && legacy && (
        <>
          <input type="hidden" name="salesperson_legacy" value={legacy} />
          <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-400">
            <span className="min-w-0 flex-1">Old entry: <span className="font-semibold">“{legacy}”</span> — kept as typed until you pick a salesperson.</span>
            <button type="button" onClick={clearLegacy}
              className="px-2 min-h-[32px] rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10">
              Remove
            </button>
          </div>
        </>
      )}
      {renderSlot(0)}
      {(showSecond || ids.length > 1) ? renderSlot(1) : (
        ids.length === 1 && adding === null && (
          <button type="button" onClick={() => setShowSecond(true)}
            className="inline-flex items-center gap-1.5 text-sm text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 min-h-[44px]">
            <Plus size={16} /> Add second salesperson
          </button>
        )
      )}
      {list.length === 0 && !canAdd && (
        <p className="text-xs text-neutral-500 dark:text-neutral-400">No salespersons yet — the owner can add them in Settings → Salespersons.</p>
      )}
      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  )
}
