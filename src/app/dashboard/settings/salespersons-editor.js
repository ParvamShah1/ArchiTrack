'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createSalesperson, updateSalesperson } from '@/app/actions/salespersons'
import { Plus, Check, X, Pencil } from 'lucide-react'
import SettingsRow from './settings-row'

// Settings → Salespersons: the list people pick from on sites, challans and
// quotations. Salespersons are never deleted (history stays linked); an
// inactive one disappears from the pick lists.

export default function SalespersonsEditor({ salespersons = [] }) {
  const router = useRouter()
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

  return (
    <SettingsRow
      title="Salesperson list"
      hint="The list your team picks from on sites, challans and quotations. Renaming updates every record linked to that person. Switched-off names stay on old challans but are hidden on new ones."
    >
      <form onSubmit={handleAdd} className="flex items-center gap-2 mb-3">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Add a salesperson, e.g. Raj"
          aria-label="New salesperson name"
          className="field flex-1 min-w-0"
        />
        <button type="submit" disabled={adding || !newName.trim()} className="btn btn-primary shrink-0">
          <Plus size={20} /> {adding ? 'Adding…' : 'Add'}
        </button>
      </form>

      {error && <p role="alert" className="status-bad mb-3">{error}</p>}

      {salespersons.length === 0 ? (
        <p className="muted">No salespersons yet. Add the people who handle your sites and sales.</p>
      ) : (
        <ul className="list-card">
          {[...active, ...inactive].map(s => (
            <li key={s.id} className="row gap-2">
              {editingId === s.id ? (
                <>
                  <input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleRename(s.id) } }}
                    autoFocus
                    aria-label={`New name for ${s.name}`}
                    className="field field-sm flex-1 min-w-0"
                  />
                  <button type="button" onClick={() => handleRename(s.id)} disabled={busyId === s.id} aria-label="Save name"
                    className="btn-icon-plain">
                    <Check size={22} />
                  </button>
                  <button type="button" onClick={() => setEditingId(null)} aria-label="Cancel"
                    className="btn-icon-plain -mr-2">
                    <X size={22} />
                  </button>
                </>
              ) : (
                <>
                  <span className="flex-1 min-w-0 flex flex-col gap-px">
                    <span className="row-title">{s.name}</span>
                    <span className={`text-[15px] ${s.is_active ? 'status-ok' : 'muted'}`}>{s.is_active ? 'Active' : 'Switched off'}</span>
                  </span>
                  <button type="button" onClick={() => { setEditingId(s.id); setEditName(s.name) }} aria-label={`Rename ${s.name}`} title="Rename"
                    className="btn-icon-plain">
                    <Pencil size={20} />
                  </button>
                  <button type="button" onClick={() => handleActive(s)} disabled={busyId === s.id}
                    className="btn btn-ghost btn-sm h-11 -mr-2">
                    {s.is_active ? 'Switch off' : 'Switch on'}
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </SettingsRow>
  )
}
