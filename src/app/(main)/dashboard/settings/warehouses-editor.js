'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createWarehouse, updateWarehouse, deleteWarehouse, setDefaultWarehouse } from '@/app/actions/warehouses'
import SettingsRow from './settings-row'
import { useSettingsView, SubScreen, ItemRow, SAVE_BAR, SAVE_BUTTON, SOFT_BUTTON, SOFT_DANGER, PAIR_BUTTON } from './settings-view'

export default function WarehousesEditor({ warehouses = [] }) {
  const router = useRouter()
  const { view, open, close } = useSettingsView()
  const editing = warehouses.find(w => view === `edit-${w.id}`) || null
  const shown = warehouses.find(w => view === `warehouse-${w.id}`) || null
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [notice, setNotice] = useState('')
  const [filled, setFilled] = useState(false)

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
    setFilled(false)
    close()
    router.refresh()
  }

  async function handleDelete(w) {
    if (!confirm(`Delete warehouse "${w.name}"? Only allowed when it holds no stock.`)) return
    setBusyId(w.id)
    setNotice('')
    const result = await deleteWarehouse(w.id)
    setBusyId(null)
    if (result?.error) alert('Error: ' + result.error)
    else { close(); router.refresh() }
  }

  async function handleSetDefault(w) {
    setBusyId(w.id)
    setNotice('')
    const result = await setDefaultWarehouse(w.id)
    setBusyId(null)
    if (result?.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  return (
    <>
      <SettingsRow>
        {warehouses.length > 0 && (
          <div className="list-card">
            {warehouses.map(w => (
              <ItemRow
                key={w.id} title={w.name} sub={w.address || 'No address'} valueSub={w.is_default ? 'Default' : null}
                onClick={() => { setNotice(''); open(`warehouse-${w.id}`) }} disabled={busyId === w.id}
              />
            ))}
          </div>
        )}
        {warehouses.length > 1 && (
          <Link href="/dashboard/inventory/transfers" className={SOFT_BUTTON}>Move stock between them</Link>
        )}
        {notice && <p role="status" className="status-ok">{notice}</p>}
      </SettingsRow>

      {shown && (
        <SubScreen name={`warehouse-${shown.id}`} title={shown.name} sub={shown.address || 'No address'} search>
          {shown.is_default && <p className="muted">Default warehouse</p>}
          <div className="grid grid-cols-2 gap-2.5">
            <Link href="/dashboard/inventory" className={PAIR_BUTTON}>See stock</Link>
            <button type="button" onClick={() => open(`edit-${shown.id}`)} disabled={busyId === shown.id} className={PAIR_BUTTON}>Edit</button>
            {!shown.is_default && (
              <button type="button" onClick={() => handleSetDefault(shown)} disabled={busyId === shown.id} className={PAIR_BUTTON}>Make default</button>
            )}
          </div>
          {warehouses.length > 1 && !shown.is_default && (
            <button type="button" onClick={() => handleDelete(shown)} disabled={busyId === shown.id} className={SOFT_DANGER}>Delete warehouse</button>
          )}
        </SubScreen>
      )}

      <SubScreen name={editing ? `edit-${editing.id}` : 'add'} title={editing ? 'Edit warehouse' : 'Add warehouse'}>
        <form
          key={editing?.id || 'new'} onSubmit={handleSubmit} className="flex flex-col gap-4"
          onChange={(e) => setFilled(e.currentTarget.checkValidity())}
        >
          <div>
            <label htmlFor="warehouse_name" className="field-label">Name</label>
            <input id="warehouse_name" name="name" required defaultValue={editing?.name || ''} placeholder="Godown 2" className="field" />
          </div>
          <div>
            <label htmlFor="warehouse_address" className="field-label">Address (optional)</label>
            <input id="warehouse_address" name="address" defaultValue={editing?.address || ''} placeholder="Area or landmark" className="field" />
          </div>
          {!editing && (
            <p className="muted">
              Every company starts here with zero stock. Sizes and companies are shared; only the quantities differ.
            </p>
          )}
          <div className={SAVE_BAR}>
            <button type="submit" disabled={saving || (!editing && !filled)} className={SAVE_BUTTON}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Add warehouse'}
            </button>
          </div>
        </form>
      </SubScreen>
    </>
  )
}
