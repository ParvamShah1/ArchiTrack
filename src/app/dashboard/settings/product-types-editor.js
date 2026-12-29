'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createProductType, deleteProductType } from '@/app/actions/product-types'
import { Plus, Trash2, X } from 'lucide-react'
import { useEscapeKey } from '@/lib/hooks/use-escape-key'
import SettingsRow from './settings-row'

export default function ProductTypesEditor({ productTypes }) {
  const router = useRouter()
  const [showForm, setShowForm] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEscapeKey(() => setShowForm(false), showForm)

  async function handleAdd(e) {
    e.preventDefault()
    setIsSubmitting(true)

    const formData = new FormData(e.target)
    const result = await createProductType(formData)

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

  async function handleDelete(type) {
    if (!confirm(`Delete "${type.name}"? This will permanently delete all companies, inventory items, and configuration for this product type.`)) return

    const result = await deleteProductType(type.id)
    if (result.error) {
      alert('Error: ' + result.error)
    } else {
      router.refresh()
    }
  }

  return (
    <SettingsRow
      title="Product types"
      hint="The kinds of stock you sell. Each gets its own inventory page and companies list."
      action={!showForm && (
        <button
          onClick={() => setShowForm(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-brand text-brand-contrast rounded-xl font-medium text-sm hover:bg-brand-dark transition-colors"
        >
          <Plus size={16} />
          Add Type
        </button>
      )}
    >

      {showForm && (
        <form onSubmit={handleAdd} className="flex gap-3 mb-4 p-4 bg-neutral-50 dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800">
          <input
            type="text"
            name="name"
            required
            placeholder="Product type name (e.g. Laminate)"
            className="flex-1 px-4 py-2.5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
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

      <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
        {productTypes.map(type => (
          <div key={type.id} className="flex items-center justify-between py-3">
            <span className="font-medium text-neutral-900 dark:text-neutral-100">{type.name}</span>
            <button
              onClick={() => handleDelete(type)}
              className="p-2.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
              title={`Delete ${type.name}`}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
    </SettingsRow>
  )
}
