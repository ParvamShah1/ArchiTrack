'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { addLetterhead, updateLetterhead, deleteLetterhead } from '@/app/actions/letterheads'
import { FileSignature, Plus, Trash2, Pencil, X } from 'lucide-react'

export default function LetterheadsEditor({ letterheads = [], tenant }) {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)

  const showForm = isOpen || !!editing

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    const fd = new FormData(e.target)
    const result = editing ? await updateLetterhead(editing.id, fd) : await addLetterhead(fd)
    setSaving(false)
    if (result?.error) alert('Error: ' + result.error)
    else { e.target.reset(); setIsOpen(false); setEditing(null); router.refresh() }
  }

  async function handleDelete(lh) {
    if (!confirm(`Remove the "${lh.label}" header? Challans printed under it will fall back to your main business details.`)) return
    setBusyId(lh.id)
    const result = await deleteLetterhead(lh.id)
    setBusyId(null)
    if (result?.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  function closeForm() { setIsOpen(false); setEditing(null) }

  const inputClass = 'w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand'
  const hint = 'text-xs text-neutral-500 dark:text-neutral-400 mt-1'

  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-5">
        <div>
          <h2 className="text-xl font-bold text-brand">Challan Headers</h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            Extra shop names to print challans under. Add one only if you trade under more than one name —
            a dropdown then appears on the challan form. Leave a field blank to use your main business details.
          </p>
        </div>
        {!showForm && (
          <button
            onClick={() => setIsOpen(true)}
            className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium text-sm transition-colors"
          >
            <Plus size={17} /> Add Header
          </button>
        )}
      </div>

      {/* Always-present default */}
      <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 mb-2 flex items-center gap-3">
        <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-neutral-100 dark:bg-white/5 hidden sm:flex items-center justify-center text-neutral-600 dark:text-neutral-300">
          <FileSignature size={18} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-medium text-neutral-900 dark:text-neutral-100">
            {tenant?.business_name || tenant?.name}
            <span className="ml-2 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-white/10 text-neutral-600 dark:text-neutral-300">
              Main
            </span>
          </div>
          <div className="text-sm text-neutral-500 dark:text-neutral-400">
            Your business details {tenant?.logo_url ? '· with logo' : '· no logo'}
          </div>
        </div>
      </div>

      {letterheads.map(lh => (
        <div key={lh.id} className="border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 mb-2 flex items-center gap-3">
          <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-neutral-100 dark:bg-white/5 hidden sm:flex items-center justify-center text-neutral-600 dark:text-neutral-300">
            <FileSignature size={18} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
              {lh.business_name}
              <span className="ml-2 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-brand/10 text-brand border border-brand/20">
                {lh.label}
              </span>
              {lh.is_default && (
                <span className="ml-2 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-white/10 text-neutral-600 dark:text-neutral-300">
                  Default
                </span>
              )}
            </div>
            <div className="text-sm text-neutral-500 dark:text-neutral-400 truncate">
              {lh.show_logo ? 'With logo' : 'No logo'}
              {lh.gstin ? ` · GSTIN ${lh.gstin}` : ''}
              {lh.phone ? ` · ${lh.phone}` : ''}
            </div>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <button onClick={() => { setEditing(lh); setIsOpen(false) }} disabled={busyId === lh.id} title="Edit header"
              className="inline-flex items-center justify-center w-11 h-11 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors disabled:opacity-50">
              <Pencil size={17} />
            </button>
            <button onClick={() => handleDelete(lh)} disabled={busyId === lh.id} title="Remove header"
              className="inline-flex items-center justify-center w-11 h-11 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors disabled:opacity-50">
              <Trash2 size={17} />
            </button>
          </div>
        </div>
      ))}

      {showForm && (
        <form key={editing?.id || 'new'} onSubmit={handleSubmit}
          className="mt-4 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 sm:p-5 bg-neutral-50 dark:bg-neutral-900 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">{editing ? 'Edit Header' : 'Add Header'}</h3>
            <button type="button" onClick={closeForm} aria-label="Cancel"
              className="inline-flex items-center justify-center w-9 h-9 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors">
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="label" className="block text-sm font-medium mb-2">Label <span className="text-red-500">*</span></label>
              <input type="text" id="label" name="label" required defaultValue={editing?.label || ''} className={inputClass} placeholder="e.g. Imported" />
              <p className={hint}>Shown in the challan dropdown only — never printed</p>
            </div>
            <div>
              <label htmlFor="business_name" className="block text-sm font-medium mb-2">Shop Name <span className="text-red-500">*</span></label>
              <input type="text" id="business_name" name="business_name" required defaultValue={editing?.business_name || ''} className={inputClass} placeholder="Name printed on the challan" />
            </div>
          </div>

          <div>
            <label htmlFor="address" className="block text-sm font-medium mb-2">
              Address <span className="text-neutral-400 dark:text-neutral-500">(blank = use main)</span>
            </label>
            <textarea id="address" name="address" rows={2} defaultValue={editing?.address || ''} className={`${inputClass} resize-none`} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="phone" className="block text-sm font-medium mb-2">
                Phone <span className="text-neutral-400 dark:text-neutral-500">(blank = use main)</span>
              </label>
              <input type="text" id="phone" name="phone" defaultValue={editing?.phone || ''} className={inputClass} />
            </div>
            <div>
              <label htmlFor="gstin" className="block text-sm font-medium mb-2">
                GSTIN <span className="text-neutral-400 dark:text-neutral-500">(blank = use main)</span>
              </label>
              <input type="text" id="gstin" name="gstin" maxLength={15} defaultValue={editing?.gstin || ''}
                onChange={(e) => { e.target.value = e.target.value.toUpperCase() }}
                className={`${inputClass} font-mono uppercase`} />
            </div>
          </div>

          <label className="flex items-start gap-3 cursor-pointer">
            <input type="checkbox" name="show_logo" value="true"
              defaultChecked={editing ? editing.show_logo : true}
              className="mt-1 w-5 h-5 flex-shrink-0 accent-brand" />
            <span>
              <span className="font-medium text-neutral-900 dark:text-neutral-100">Print logo on this header</span>
              <span className="block text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Untick for a challan with no logo at all. When ticked, your main business logo is used.
              </span>
            </span>
          </label>

          <label className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" name="is_default" value="true" defaultChecked={!!editing?.is_default} className="w-5 h-5 accent-brand" />
            <span className="text-sm text-neutral-700 dark:text-neutral-300">Pre-select this header on new challans</span>
          </label>

          <div className="flex gap-3 pt-1">
            <button type="submit" disabled={saving}
              className="flex-1 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50">
              {saving ? 'Saving...' : editing ? 'Update Header' : 'Add Header'}
            </button>
            <button type="button" onClick={closeForm}
              className="px-6 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors">
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
