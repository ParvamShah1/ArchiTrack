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
            placeholder="e.g. Laminate"
            aria-label="Product type name"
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

      <div className="list-card">
        {productTypes.map(type => (
          <div key={type.id} className="row justify-between">
            <span className="row-title">{type.name}</span>
            <button
              onClick={() => handleDelete(type)}
              className="btn-icon-plain -mr-2 text-red-700 dark:text-red-400"
              title={`Delete ${type.name}`}
              aria-label={`Delete ${type.name}`}
            >
              <Trash2 size={20} />
            </button>
          </div>
        ))}
      </div>
    </SettingsRow>
  )
}
