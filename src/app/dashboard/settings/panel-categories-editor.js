'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createPanelCategory, deletePanelCategory, countPanelsInCategory } from '@/app/actions/panel-categories'
import { Plus, Trash2, X } from 'lucide-react'
import { useEscapeKey } from '@/lib/hooks/use-escape-key'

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
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
      <div className="flex justify-between items-center mb-4">
        <div>
          <h3 className="text-lg font-semibold">Panel Categories</h3>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">Categories available when adding a Code to Code panel</p>
        </div>
        {!showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="flex items-center gap-2 px-4 py-2 bg-brand text-brand-contrast rounded-xl font-medium text-sm hover:bg-brand-dark transition-colors"
          >
            <Plus size={16} />
            Add Category
          </button>
        )}
      </div>

      {showForm && (
        <form onSubmit={handleAdd} className="flex gap-3 mb-4 p-4 bg-neutral-50 dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800">
          <input
            type="text"
            name="name"
            required
            placeholder="Category name (e.g. Acrylic)"
            className="flex-1 min-w-0 px-4 py-2.5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
            autoFocus
          />
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-5 py-2.5 bg-brand text-brand-contrast rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50"
          >
            {isSubmitting ? 'Adding...' : 'Add'}
          </button>
          <button
            type="button"
            onClick={() => setShowForm(false)}
            className="p-2.5 text-neutral-500 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl transition-colors"
          >
            <X size={18} />
          </button>
        </form>
      )}

      {categories.length === 0 ? (
        <p className="py-3 text-sm text-amber-600 dark:text-amber-400">
          No categories left. Add at least one — panels can&apos;t be categorised without it.
        </p>
      ) : (
        <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
          {categories.map(category => (
            <div key={category.id} className="flex items-center justify-between py-3">
              <span className="font-medium text-neutral-900 dark:text-neutral-100">{category.name}</span>
              <button
                onClick={() => handleDelete(category)}
                className="p-2.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                title={`Delete ${category.name}`}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
