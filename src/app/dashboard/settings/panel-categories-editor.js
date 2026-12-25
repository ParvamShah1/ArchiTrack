'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createPanelCategory, deletePanelCategory, countPanelsInCategory } from '@/app/actions/panel-categories'
import { Plus, Trash2, X } from 'lucide-react'
import { useEscapeKey } from '@/lib/hooks/use-escape-key'
import SettingsRow from './settings-row'

export default function PanelCategoriesEditor({ categories }) {
  const router = useRouter()
  const [showForm, setShowForm] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEscapeKey(() => setShowForm(false), showForm)

  async function handleAdd(e) {
    e.preventDefault()
    setIsSubmitting(true)

    const formData = new FormData(e.target)
    const result = await createPanelCategory(formData)

    if (result.error) {
      alert('Error: ' + result.error)
      setIsSubmitting(false)
    } else {
      e.target.reset()
      setShowForm(false)
      setIsSubmitting(false)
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
    <SettingsRow
      title="Panel categories"
      hint="Categories offered when adding a Code to Code panel."
      action={!showForm && (
        <button
          onClick={() => setShowForm(true)}
          className="btn btn-primary"
        >
          <Plus size={20} />
          Add
        </button>
      )}
    >

      {showForm && (
        <form onSubmit={handleAdd} className="card flex items-center gap-2 mb-3 p-3">
          <input
            type="text"
            name="name"
            required
            placeholder="e.g. Acrylic"
            aria-label="Category name"
            className="field flex-1 min-w-0"
            autoFocus
          />
          <button
            type="submit"
            disabled={isSubmitting}
            className="btn btn-primary shrink-0"
          >
            {isSubmitting ? 'Adding…' : 'Add'}
          </button>
          <button
            type="button"
            onClick={() => setShowForm(false)}
            aria-label="Cancel"
            className="btn-icon-plain"
          >
            <X size={22} />
          </button>
        </form>
      )}

      {categories.length === 0 ? (
        <p className="status-warn">
          No categories left. Add at least one, panels can&apos;t be categorised without it.
        </p>
      ) : (
        <div className="list-card">
          {categories.map(category => (
            <div key={category.id} className="row justify-between">
              <span className="row-title">{category.name}</span>
              <button
                onClick={() => handleDelete(category)}
                className="btn-icon-plain -mr-2 text-red-700 dark:text-red-400"
                title={`Delete ${category.name}`}
                aria-label={`Delete ${category.name}`}
              >
                <Trash2 size={20} />
              </button>
            </div>
          ))}
        </div>
      )}
    </SettingsRow>
  )
}
