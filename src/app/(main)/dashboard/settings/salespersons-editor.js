'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createSalesperson, updateSalesperson } from '@/app/actions/salespersons'
import { Check, X } from 'lucide-react'
import SettingsRow from './settings-row'
import { SwitchRow } from './switch'
import { useSettingsView, SubScreen, SAVE_BAR, SAVE_BUTTON, PAIR_BUTTON } from './settings-view'

// Settings → Salespersons: the list people pick from on sites, challans and
// quotations. Salespersons are never deleted (history stays linked); an
// inactive one disappears from the pick lists.

export default function SalespersonsEditor({ salespersons = [] }) {
  const router = useRouter()
  const { open, close } = useSettingsView()
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editName, setEditName] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')

  async function handleAdd(e) {
    e.preventDefault()
    if (!newName.trim()) return
    setAdding(true)
    setError('')
    const result = await createSalesperson(newName)
    setAdding(false)
    if (result?.error) return setError(result.error)
    setNewName('')
    close()
    router.refresh()
  }

  async function handleRename(id) {
    setBusyId(id)
    setError('')
    const result = await updateSalesperson(id, { name: editName })
    setBusyId(null)
    if (result?.error) return setError(result.error)
    setEditingId(null)
    router.refresh()
  }

  async function handleActive(s) {
    setBusyId(s.id)
    setError('')
    const result = await updateSalesperson(s.id, { isActive: !s.is_active })
    setBusyId(null)
    if (result?.error) return setError(result.error)
    router.refresh()
  }

  const active = salespersons.filter(s => s.is_active)
  const inactive = salespersons.filter(s => !s.is_active)

  const list = [...active, ...inactive]

  return (
    <>
      <SettingsRow>
        {error && <p role="alert" className="status-bad">{error}</p>}
        {list.length === 0 && (
          <p className="muted">No salespersons yet. Add the people who handle your sites and sales.</p>
        )}
        {list.map(s => (
          <SwitchRow
            key={s.id} title={s.name} hint={s.is_active ? 'Active' : 'Switched off'}
            checked={s.is_active} onChange={() => handleActive(s)} disabled={busyId === s.id}
          />
        ))}
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={() => { setError(''); open('rename') }} disabled={list.length === 0} className={PAIR_BUTTON}>Rename</button>
          <button type="button" onClick={() => open('match')} className={PAIR_BUTTON}>Match old names</button>
        </div>
      </SettingsRow>

      <SubScreen name="add" title="Add salesperson">
        <form onSubmit={handleAdd} className="flex flex-col gap-4">
          <div>
            <label htmlFor="salesperson_name" className="field-label">Name</label>
            <input id="salesperson_name" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Raj" className="field" autoFocus />
          </div>
          {error && <p role="alert" className="status-bad">{error}</p>}
          <div className={SAVE_BAR}>
            <button type="submit" disabled={adding || !newName.trim()} className={SAVE_BUTTON}>
              {adding ? 'Adding…' : 'Add'}
            </button>
          </div>
        </form>
      </SubScreen>

      <SubScreen name="rename" title="Rename">
        <p className="muted">Tap a name to change it. Every record linked to that person changes too.</p>
        {error && <p role="alert" className="status-bad">{error}</p>}
        <ul className="list-card">
          {list.map(s => (
            <li key={s.id}>
              {editingId === s.id ? (
                <div className="row gap-1">
                  <input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') { e.preventDefault(); handleRename(s.id) }
                      if (e.key === 'Escape') { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); setEditingId(null) }
                    }}
                    autoFocus
                    aria-label={`New name for ${s.name}`}
                    className="field field-sm flex-1 min-w-0"
                  />
                  <button type="button" onClick={() => handleRename(s.id)} disabled={busyId === s.id} aria-label="Save name" className="btn-icon-plain">
                    <Check size={22} />
                  </button>
                  <button type="button" onClick={() => setEditingId(null)} aria-label="Cancel" className="btn-icon-plain -mr-2.5">
                    <X size={22} />
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => { setEditingId(s.id); setEditName(s.name) }} aria-label={`Rename ${s.name}`} className="row w-full text-left row-title">
                  {s.name}
                </button>
              )}
            </li>
          ))}
        </ul>
      </SubScreen>
    </>
  )
}
