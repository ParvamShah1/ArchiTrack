'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createSalesperson, updateSalesperson } from '@/app/actions/salespersons'
import { UserPlus, Check, X, Pencil } from 'lucide-react'
import SettingsRow from './settings-row'

// Settings → Salespersons: the list people pick from on sites, challans and
// quotations. Salespersons are never deleted (history stays linked); an
// inactive one disappears from the pick lists.

const inputClass = 'w-full px-4 py-3 text-base sm:text-sm bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand'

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
      title="Salespersons"
      hint="The list your team picks from on sites, challans and quotations. Renaming updates every record linked to that person."
    >
      <form onSubmit={handleAdd} className="flex gap-2 mb-4">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Add a salesperson, e.g. Raj"
          className={inputClass}
        />
        <button type="submit" disabled={adding || !newName.trim()}
          className="inline-flex items-center gap-2 px-4 min-h-[44px] bg-brand text-brand-contrast hover:bg-brand-dark rounded-xl font-medium text-sm whitespace-nowrap disabled:opacity-50">
          <UserPlus size={16} /> {adding ? 'Adding…' : 'Add'}
        </button>
      </form>

      {error && <p className="text-sm text-red-600 dark:text-red-400 mb-3">{error}</p>}

      {salespersons.length === 0 && (
        <p className="text-sm text-neutral-500 dark:text-neutral-400">No salespersons yet. Add the people who handle your sites and sales.</p>
      )}

      <ul className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden">
        {[...active, ...inactive].map(s => (
          <li key={s.id} className="flex items-center gap-2 px-4 py-2 min-h-[52px] bg-white dark:bg-neutral-900">
            {editingId === s.id ? (
              <>
                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleRename(s.id) } }}
                  autoFocus
                  className={inputClass}
                />
                <button type="button" onClick={() => handleRename(s.id)} disabled={busyId === s.id} aria-label="Save name"
                  className="inline-flex items-center justify-center w-11 h-11 flex-shrink-0 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 rounded-lg">
                  <Check size={18} />
                </button>
                <button type="button" onClick={() => setEditingId(null)} aria-label="Cancel"
                  className="inline-flex items-center justify-center w-11 h-11 flex-shrink-0 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg">
                  <X size={18} />
                </button>
              </>
            ) : (
              <>
                <span className={`flex-1 min-w-0 truncate font-medium ${s.is_active ? 'text-neutral-900 dark:text-neutral-100' : 'text-neutral-400 line-through'}`}>
                  {s.name}
                </span>
                {!s.is_active && (
                  <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-white/5 text-neutral-500">Inactive</span>
                )}
                <button type="button" onClick={() => { setEditingId(s.id); setEditName(s.name) }} aria-label={`Rename ${s.name}`}
                  className="inline-flex items-center justify-center w-11 h-11 flex-shrink-0 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg">
                  <Pencil size={16} />
                </button>
                <button type="button" onClick={() => handleActive(s)} disabled={busyId === s.id}
                  className="px-3 min-h-[44px] text-sm rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 disabled:opacity-50">
                  {s.is_active ? 'Deactivate' : 'Activate'}
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </SettingsRow>
  )
}
