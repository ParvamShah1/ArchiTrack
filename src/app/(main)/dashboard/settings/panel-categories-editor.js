'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createPanelCategory, deletePanelCategory, countPanelsInCategory } from '@/app/actions/panel-categories'
import SettingsRow from './settings-row'
import { useSettingsView, SubScreen, ItemRow, SAVE_BAR, SAVE_BUTTON } from './settings-view'

function panelCount(category) {
  const n = category.panels?.[0]?.count
  return n == null ? undefined : `${n} ${n === 1 ? 'panel' : 'panels'}`
}

export default function PanelCategoriesEditor({ categories }) {
  const router = useRouter()
  const { close } = useSettingsView()
  const [name, setName] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleAdd(e) {
    e.preventDefault()
    setIsSubmitting(true)

    const formData = new FormData(e.target)
    const result = await createPanelCategory(formData)

    if (result.error) {
      alert('Error: ' + result.error)
      setIsSubmitting(false)
    } else {
      setName('')
      setIsSubmitting(false)
      close()
      router.refresh()
    }
  }

  async function handleDelete(category) {
    const inUse = await countPanelsInCategory(category.id)
    const warning = inUse > 0
      ? `Delete "${category.name}"? ${inUse} panel${inUse === 1 ? '' : 's'} using it will be left without a category. The panels themselves are kept.`
      : `Delete "${category.name}"?`

    if (!confirm(warning)) return

    const result = await deletePanelCategory(category.id)
    if (result.error) {
      alert('Error: ' + result.error)
    } else {
      router.refresh()
    }
  }

  return (
    <>
      <SettingsRow>
        {categories.length === 0 ? (
          <p className="status-warn">
            No categories left. Add at least one, panels can&apos;t be categorised without it.
          </p>
        ) : (
          <div className="list-card">
            {categories.map(category => (
              <ItemRow
                key={category.id} title={category.name} sub={panelCount(category)}
                value={<span className="status-bad">Delete</span>}
                label={`Delete ${category.name}`} onClick={() => handleDelete(category)}
              />
            ))}
          </div>
        )}
      </SettingsRow>

      <SubScreen name="add" title="Add panel category">
        <form onSubmit={handleAdd} className="flex flex-col gap-4">
          <div>
            <label htmlFor="category_name" className="field-label">Category</label>
            <input
              id="category_name" type="text" name="name" required placeholder="Acrylic"
              value={name} onChange={(e) => setName(e.target.value)} className="field" autoFocus
            />
          </div>
          <div className={SAVE_BAR}>
            <button type="submit" disabled={isSubmitting || !name.trim()} className={SAVE_BUTTON}>
              {isSubmitting ? 'Adding…' : 'Add'}
            </button>
          </div>
        </form>
      </SubScreen>
    </>
  )
}
