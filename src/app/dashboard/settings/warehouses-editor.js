'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createWarehouse, updateWarehouse, deleteWarehouse, setDefaultWarehouse } from '@/app/actions/warehouses'
import { Warehouse, Plus, Trash2, Pencil, X, Star } from 'lucide-react'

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

  const inputClass = 'w-full px-4 py-3 text-base sm:text-sm bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand'

  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-5">
        <div>
          <h2 className="text-xl font-bold text-brand">Warehouses</h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            Places you keep stock. Sizes, thicknesses, grades and companies are shared across all of them;
            only quantities differ. With more than one warehouse, a warehouse picker and a Transfer Stock
            button appear on the inventory pages.
          </p>
        </div>
        {!showForm && (
          <button
            onClick={() => setIsOpen(true)}
            className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium text-sm transition-colors"
          >
            <Plus size={17} /> Add Warehouse
          </button>
        )}
      </div>

      {warehouses.map(w => (
        <div key={w.id} className="border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 mb-2 flex items-center gap-3">
          <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-neutral-100 dark:bg-white/5 hidden sm:flex items-center justify-center text-neutral-600 dark:text-neutral-300">
            <Warehouse size={18} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
              {w.name}
              {w.is_default && (
                <span className="ml-2 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-brand/10 text-brand border border-brand/20">
                  Default
                </span>
              )}
            </div>
            <div className="text-sm text-neutral-500 dark:text-neutral-400 truncate">
              {w.address || 'No address'}
            </div>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            {!w.is_default && (
              <button onClick={() => handleSetDefault(w)} disabled={busyId === w.id} title="Make default"
                className="inline-flex items-center justify-center w-11 h-11 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors disabled:opacity-50">
                <Star size={17} />
              </button>
            )}
            <button onClick={() => { setEditing(w); setIsOpen(false) }} disabled={busyId === w.id} title="Edit warehouse"
              className="inline-flex items-center justify-center w-11 h-11 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors disabled:opacity-50">
              <Pencil size={17} />
            </button>
            {warehouses.length > 1 && !w.is_default && (
              <button onClick={() => handleDelete(w)} disabled={busyId === w.id} title="Delete warehouse"
                className="inline-flex items-center justify-center w-11 h-11 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors disabled:opacity-50">
                <Trash2 size={17} />
              </button>
            )}
          </div>
        </div>
      ))}

      {notice && (
        <p className="text-emerald-700 dark:text-emerald-400 text-sm mt-2">{notice}</p>
      )}

      {showForm && (
        <form key={editing?.id || 'new'} onSubmit={handleSubmit}
          className="mt-4 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 sm:p-5 bg-neutral-50 dark:bg-neutral-900 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">{editing ? 'Edit Warehouse' : 'Add Warehouse'}</h3>
            <button type="button" onClick={closeForm} aria-label="Cancel"
              className="inline-flex items-center justify-center w-11 h-11 -m-2 text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 rounded-lg">
              <X size={18} />
            </button>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Name</label>
            <input name="name" required defaultValue={editing?.name || ''} placeholder="e.g. Godown 2" className={inputClass} />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Address <span className="text-neutral-400 font-normal">(optional)</span></label>
            <input name="address" defaultValue={editing?.address || ''} placeholder="Area / landmark" className={inputClass} />
          </div>
          {!editing && (
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Every company gets a zero-stock grid in the new warehouse right away.
            </p>
          )}
          <div className="flex flex-col-reverse sm:flex-row gap-3">
            <button type="button" onClick={closeForm} disabled={saving}
              className="flex-1 px-4 py-2.5 bg-neutral-200 dark:bg-neutral-700 hover:bg-neutral-300 dark:hover:bg-neutral-600 rounded-xl font-medium transition-colors disabled:opacity-50">
              Cancel
            </button>
            <button type="submit" disabled={saving}
              className="flex-1 px-4 py-2.5 bg-brand text-brand-contrast hover:bg-brand-dark rounded-xl font-medium transition-colors disabled:opacity-50">
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Warehouse'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
