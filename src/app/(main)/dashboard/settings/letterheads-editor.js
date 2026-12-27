'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { addLetterhead, updateLetterhead, deleteLetterhead } from '@/app/actions/letterheads'
import SettingsRow from './settings-row'
import { SwitchField } from './switch'
import { useSettingsView, SubScreen, ItemRow, SAVE_BAR, SAVE_BUTTON, SOFT_DANGER } from './settings-view'

export default function LetterheadsEditor({ letterheads = [], tenant }) {
  const router = useRouter()
  const { view, open, close } = useSettingsView()
  const editing = letterheads.find(lh => view === `header-${lh.id}`) || null
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [filled, setFilled] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    const fd = new FormData(e.target)
    const result = editing ? await updateLetterhead(editing.id, fd) : await addLetterhead(fd)
    setSaving(false)
    if (result?.error) alert('Error: ' + result.error)
    else { setFilled(false); close(); router.refresh() }
  }

  async function handleDelete(lh) {
    if (!confirm(`Remove the "${lh.label}" header? Challans printed under it will fall back to your main business details.`)) return
    setBusyId(lh.id)
    const result = await deleteLetterhead(lh.id)
    setBusyId(null)
    if (result?.error) alert('Error: ' + result.error)
    else { close(); router.refresh() }
  }

  const mainName = tenant?.business_name || tenant?.name

  return (
    <>
      <SettingsRow title="Challan headers">
        <div className="list-card">
          {/* Always there: the business details themselves */}
          <ItemRow
            title="Main" sub={mainName}
            value={letterheads.some(lh => lh.is_default) ? null : 'Default'}
            valueSub={tenant?.logo_url ? 'With logo' : 'No logo'}
          />
          {letterheads.map(lh => (
            <ItemRow
              key={lh.id}
              title={lh.label} sub={[lh.business_name, lh.gstin && `GSTIN ${lh.gstin}`, lh.phone].filter(Boolean).join(', ')}
              value={lh.is_default ? 'Default' : null}
              valueSub={lh.show_logo ? 'With logo' : 'No logo'}
              onClick={() => open(`header-${lh.id}`)} disabled={busyId === lh.id}
            />
          ))}
          <ItemRow title="Add header" sub="Print under another shop name" onClick={() => open('add')} />
        </div>
      </SettingsRow>

      <SubScreen name={editing ? `header-${editing.id}` : 'add'} title={editing ? editing.label : 'Add header'} sub={editing?.business_name}>
        <form
          key={editing?.id || 'new'} onSubmit={handleSubmit} className="flex flex-col gap-4"
          onChange={(e) => setFilled(e.currentTarget.checkValidity())}
        >
          <div>
            <label htmlFor="label" className="field-label">Label</label>
            <input type="text" id="label" name="label" required defaultValue={editing?.label || ''} className="field" placeholder="Shown to you only" />
          </div>
          <div>
            <label htmlFor="business_name" className="field-label">Shop name</label>
            <input type="text" id="business_name" name="business_name" required defaultValue={editing?.business_name || ''} className="field" />
          </div>
          <div>
            <label htmlFor="address" className="field-label">Address (optional)</label>
            <textarea id="address" name="address" rows={editing?.address ? 2 : 1} defaultValue={editing?.address || ''} className={`field resize-none ${editing?.address ? '' : '!min-h-[54px] max-md:!min-h-[52px]'}`} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="phone" className="field-label">Phone (optional)</label>
              <input type="text" id="phone" name="phone" defaultValue={editing?.phone || ''} className="field" />
            </div>
            <div>
              <label htmlFor="gstin" className="field-label">GSTIN (optional)</label>
              <input type="text" id="gstin" name="gstin" maxLength={15} defaultValue={editing?.gstin || ''}
                onChange={(e) => { e.target.value = e.target.value.toUpperCase() }}
                className="field uppercase" />
            </div>
          </div>
          <p className="muted">Address, phone and GSTIN left blank use your main business details.</p>

          <SwitchField name="show_logo" title="Print logo on this header" defaultChecked={editing ? !!editing.show_logo : true} />
          <SwitchField name="is_default" title="Choose it for new challans" defaultChecked={!!editing?.is_default} />

          <div className={SAVE_BAR}>
            <button type="submit" disabled={saving || (!editing && !filled)} className={SAVE_BUTTON}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Add header'}
            </button>
          </div>
          {editing && (
            <button type="button" onClick={() => handleDelete(editing)} disabled={busyId === editing.id} className={SOFT_DANGER}>
              Remove header
            </button>
          )}
        </form>
      </SubScreen>
    </>
  )
}
