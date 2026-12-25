'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createWarehouse, updateWarehouse, deleteWarehouse, setDefaultWarehouse } from '@/app/actions/warehouses'
import { Plus, Trash2, Pencil, X } from 'lucide-react'
import SettingsRow from './settings-row'

export default function WarehousesEditor({ warehouses = [] }) {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [notice, setNotice] = useState('')

  const showForm = isOpen || !!editing

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setNotice('')
    const fd = new FormData(e.target)
    const result = editing ? await updateWarehouse(editing.id, fd) : await createWarehouse(fd)
    setSaving(false)
    if (result?.error) {
      alert('Error: ' + result.error)
      return
    }
    if (result?.warning) alert(result.warning)
    else if (!editing && result?.added > 0) {
      setNotice(`Warehouse added. ${result.added} inventory rows created at zero stock.`)
    }
    e.target.reset()
    setIsOpen(false)
    setEditing(null)
    router.refresh()
  }

  async function handleDelete(w) {
    if (!confirm(`Delete warehouse "${w.name}"? Only allowed when it holds no stock.`)) return
    setBusyId(w.id)
    setNotice('')
    const result = await deleteWarehouse(w.id)
    setBusyId(null)
    if (result?.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  async function handleSetDefault(w) {
    setBusyId(w.id)
    setNotice('')
    const result = await setDefaultWarehouse(w.id)
    setBusyId(null)
    if (result?.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  function closeForm() { setIsOpen(false); setEditing(null) }

  return (
    <SettingsRow
      title="Warehouses"
      hint="Places you keep stock. Sizes, thicknesses, grades and companies are shared; only quantities differ. With more than one, a warehouse picker and Transfer Stock button appear on the inventory pages."
      action={!showForm && (
        <button onClick={() => setIsOpen(true)} className="btn btn-primary">
          <Plus size={20} /> Add
        </button>
      )}
    >
      {warehouses.length > 0 && (
        <div className="list-card">
          {warehouses.map(w => (
            <div key={w.id} className="row flex-wrap">
              <div className="flex-1 min-w-[55%] flex flex-col gap-px">
                <span className="row-title">{w.name}</span>
                <span className="row-sub break-words">
                  {w.address || 'No address'}
                  {w.is_default && ' · Default'}
                </span>
              </div>
              <div className="flex items-center shrink-0 -mr-2">
                {!w.is_default && (
                  <button onClick={() => handleSetDefault(w)} disabled={busyId === w.id} className="btn btn-ghost btn-sm h-11">
                    Make default
                  </button>
                )}
                <button onClick={() => { setEditing(w); setIsOpen(false) }} disabled={busyId === w.id} title="Edit warehouse" aria-label={`Edit warehouse ${w.name}`}
                  className="btn-icon-plain">
                  <Pencil size={20} />
                </button>
                {warehouses.length > 1 && !w.is_default && (
                  <button onClick={() => handleDelete(w)} disabled={busyId === w.id} title="Delete warehouse" aria-label={`Delete warehouse ${w.name}`}
                    className="btn-icon-plain text-red-700 dark:text-red-400">
                    <Trash2 size={20} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {notice && (
        <p role="status" className="status-ok mt-3">{notice}</p>
      )}

      {showForm && (
        <form key={editing?.id || 'new'} onSubmit={handleSubmit} className="card mt-3 p-4 md:p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[19px] font-semibold">{editing ? 'Edit warehouse' : 'Add warehouse'}</h3>
            <button type="button" onClick={closeForm} aria-label="Cancel" className="btn-icon-plain -mr-2">
              <X size={22} />
            </button>
          </div>
          <div>
            <label htmlFor="warehouse_name" className="field-label">Name</label>
            <input id="warehouse_name" name="name" required defaultValue={editing?.name || ''} placeholder="e.g. Godown 2" className="field" />
          </div>
          <div>
            <label htmlFor="warehouse_address" className="field-label">Address (optional)</label>
            <input id="warehouse_address" name="address" defaultValue={editing?.address || ''} placeholder="Area / landmark" className="field" />
          </div>
          {!editing && (
            <p className="page-sub">
              Every company gets a zero-stock grid in the new warehouse right away.
            </p>
          )}
          <div className="flex flex-col-reverse md:flex-row md:justify-end gap-3">
            <button type="button" onClick={closeForm} disabled={saving} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Add warehouse'}
            </button>
          </div>
        </form>
      )}
    </SettingsRow>
  )
}
