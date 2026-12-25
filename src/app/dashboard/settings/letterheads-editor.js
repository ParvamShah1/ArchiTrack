'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { addLetterhead, updateLetterhead, deleteLetterhead } from '@/app/actions/letterheads'
import { Plus, Trash2, Pencil, X } from 'lucide-react'
import SettingsRow from './settings-row'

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

  return (
    <SettingsRow
      title="Challan headers"
      hint="Extra shop names to print challans under. Add one only if you trade under more than one name; a dropdown then appears on the challan form. Blank fields fall back to your main business details."
      action={!showForm && (
        <button onClick={() => setIsOpen(true)} className="btn btn-primary">
          <Plus size={20} /> Add header
        </button>
      )}
    >
      <div className="list-card">
        {/* Always-present default */}
        <div className="row">
          <div className="flex-1 min-w-0 flex flex-col gap-px">
            <span className="row-title">{tenant?.business_name || tenant?.name}</span>
            <span className="row-sub">
              Main · your business details {tenant?.logo_url ? '· with logo' : '· no logo'}
            </span>
          </div>
        </div>

        {letterheads.map(lh => (
          <div key={lh.id} className="row">
            <div className="flex-1 min-w-0 flex flex-col gap-px">
              <span className="row-title">{lh.business_name}</span>
              <span className="row-sub break-words">
                {lh.label}
                {lh.is_default ? ' · Default' : ''}
                {lh.show_logo ? ' · With logo' : ' · No logo'}
                {lh.gstin ? ` · GSTIN ${lh.gstin}` : ''}
                {lh.phone ? ` · ${lh.phone}` : ''}
              </span>
            </div>
            <div className="flex items-center shrink-0 -mr-2">
              <button onClick={() => { setEditing(lh); setIsOpen(false) }} disabled={busyId === lh.id} title="Edit header" aria-label={`Edit header ${lh.label}`}
                className="btn-icon-plain">
                <Pencil size={20} />
              </button>
              <button onClick={() => handleDelete(lh)} disabled={busyId === lh.id} title="Remove header" aria-label={`Remove header ${lh.label}`}
                className="btn-icon-plain text-red-700 dark:text-red-400">
                <Trash2 size={20} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {showForm && (
        <form key={editing?.id || 'new'} onSubmit={handleSubmit} className="card mt-3 p-4 md:p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[19px] font-semibold">{editing ? 'Edit header' : 'Add header'}</h3>
            <button type="button" onClick={closeForm} aria-label="Cancel" className="btn-icon-plain -mr-2">
              <X size={22} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="label" className="field-label">Label</label>
              <input type="text" id="label" name="label" required defaultValue={editing?.label || ''} className="field" placeholder="e.g. Imported" />
              <p className="text-sm muted mt-1.5">Shown in the challan dropdown only, never printed</p>
            </div>
            <div>
              <label htmlFor="business_name" className="field-label">Shop name</label>
              <input type="text" id="business_name" name="business_name" required defaultValue={editing?.business_name || ''} className="field" placeholder="Name printed on the challan" />
            </div>
          </div>

          <div>
            <label htmlFor="address" className="field-label">Address (blank = use main)</label>
            <textarea id="address" name="address" rows={2} defaultValue={editing?.address || ''} className="field resize-none" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="phone" className="field-label">Phone (blank = use main)</label>
              <input type="text" id="phone" name="phone" defaultValue={editing?.phone || ''} className="field" />
            </div>
            <div>
              <label htmlFor="gstin" className="field-label">GSTIN (blank = use main)</label>
              <input type="text" id="gstin" name="gstin" maxLength={15} defaultValue={editing?.gstin || ''}
                onChange={(e) => { e.target.value = e.target.value.toUpperCase() }}
                className="field font-mono uppercase" />
            </div>
          </div>

          <label className="flex items-start gap-3 min-h-[44px] cursor-pointer">
            <input type="checkbox" name="show_logo" value="true"
              defaultChecked={editing ? editing.show_logo : true}
              className="mt-0.5 w-6 h-6 shrink-0 accent-neutral-950 dark:accent-neutral-50" />
            <span>
              <span className="block text-[17px] font-semibold">Print logo on this header</span>
              <span className="block text-[15px] muted">
                Untick for a challan with no logo at all. When ticked, your main business logo is used.
              </span>
            </span>
          </label>

          <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
            <input type="checkbox" name="is_default" value="true" defaultChecked={!!editing?.is_default} className="w-6 h-6 shrink-0 accent-neutral-950 dark:accent-neutral-50" />
            <span className="text-[17px] font-semibold">Pre-select this header on new challans</span>
          </label>

          <div className="flex flex-col-reverse md:flex-row md:justify-end gap-3 pt-1">
            <button type="button" onClick={closeForm} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? 'Saving…' : editing ? 'Update header' : 'Add header'}
            </button>
          </div>
        </form>
      )}
    </SettingsRow>
  )
}
