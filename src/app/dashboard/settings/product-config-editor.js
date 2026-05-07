'use client'

import { useState } from 'react'
import { addConfigValue, removeConfigValue } from '@/app/actions/product-config'
import { Plus, X, Package, Ruler, Layers, Tag } from 'lucide-react'

const PRODUCT_ICONS = {
  Plywood: Layers,
  Board: Layers,
  MDF: Package,
  Flexi: Package,
}

const PRODUCT_COLORS = {
  Plywood: 'bg-amber-50 border-amber-200',
  Board: 'bg-blue-50 border-blue-200',
  MDF: 'bg-pink-50 border-pink-200',
  Flexi: 'bg-green-50 border-green-200',
}

const FIELD_LABELS = {
  measurements: { label: 'Measurements', icon: Ruler, placeholder: 'e.g. 8×4' },
  thicknesses: { label: 'Thicknesses', icon: Layers, placeholder: 'e.g. 12mm' },
  grades: { label: 'Grades / Types', icon: Tag, placeholder: 'e.g. Pink' },
}

export default function ProductConfigEditor({ config }) {
  const Icon = PRODUCT_ICONS[config.product_type] || Package
  const colorClass = PRODUCT_COLORS[config.product_type] || 'bg-neutral-50 border-neutral-200'

  // Determine which fields to show based on product type
  const fields = []
  if (config.product_type === 'Plywood' || config.product_type === 'Board') {
    fields.push('measurements', 'thicknesses')
  } else {
    // MDF, Flexi — grades + thicknesses (no measurements)
    fields.push('grades', 'thicknesses')
  }

  return (
    <div className={`border rounded-2xl p-6 ${colorClass}`}>
      <div className="flex items-center gap-3 mb-4">
        <Icon size={20} />
        <h3 className="text-lg font-bold">{config.product_type}</h3>
      </div>

      <div className="space-y-4">
        {fields.map((field) => (
          <ConfigField
            key={field}
            productType={config.product_type}
            field={field}
            values={config[field] || []}
            {...FIELD_LABELS[field]}
          />
        ))}
      </div>
    </div>
  )
}

function ConfigField({ productType, field, values, label, icon: FieldIcon, placeholder }) {
  const [newValue, setNewValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [error, setError] = useState('')

  async function handleAdd(e) {
    e.preventDefault()
    if (!newValue.trim()) return

    setLoading(true)
    setError('')

    const result = await addConfigValue(productType, field, newValue.trim())

    if (result.error) {
      setError(result.error)
    } else {
      setNewValue('')
    }
    setLoading(false)
  }

  async function handleRemove(value) {
    setRemoving(value)
    setError('')

    const result = await removeConfigValue(productType, field, value)

    if (result.error) {
      setError(result.error)
    }
    setRemoving(null)
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <FieldIcon size={14} className="text-neutral-500" />
        <span className="text-sm font-medium">{label}</span>
        <span className="text-xs text-neutral-400">({values.length})</span>
      </div>

      {/* Current values as chips */}
      <div className="flex flex-wrap gap-2 mb-2">
        {values.map((value) => (
          <span
            key={value}
            className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-neutral-200 rounded-lg text-sm"
          >
            {value}
            <button
              onClick={() => handleRemove(value)}
              disabled={removing === value}
              className="text-neutral-400 hover:text-red-500 transition-colors disabled:opacity-50"
              title={`Remove ${value}`}
            >
              <X size={14} />
            </button>
          </span>
        ))}
        {values.length === 0 && (
          <span className="text-sm text-neutral-400 italic">None configured</span>
        )}
      </div>

      {/* Add new value */}
      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          type="text"
          value={newValue}
          onChange={(e) => setNewValue(e.target.value)}
          placeholder={placeholder}
          className="flex-1 px-3 py-1.5 text-sm bg-white border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent"
        />
        <button
          type="submit"
          disabled={loading || !newValue.trim()}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium bg-brand text-white rounded-lg hover:bg-brand-dark transition-colors disabled:opacity-50"
        >
          <Plus size={14} />
          Add
        </button>
      </form>

      {error && (
        <p className="text-red-600 text-xs mt-1">{error}</p>
      )}
    </div>
  )
}
