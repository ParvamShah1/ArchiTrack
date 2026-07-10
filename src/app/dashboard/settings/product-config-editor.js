'use client'

import { useState } from 'react'
import { addConfigValue, removeConfigValue } from '@/app/actions/product-config'
import { Plus, X, Package, Ruler, Layers, Tag, Lock } from 'lucide-react'

const FIELD_LABELS = {
  measurements: { label: 'Measurements (Sizes)', icon: Ruler, placeholder: 'e.g. 8×4' },
  thicknesses: { label: 'Thicknesses', icon: Layers, placeholder: 'e.g. 12mm' },
  grades: { label: 'Grades / Colors / Types', icon: Tag, placeholder: 'e.g. Pink, H.W' },
}

const ALL_FIELDS = ['measurements', 'thicknesses', 'grades']

export default function ProductConfigEditor({ config }) {
  // Track which fields have values (counts as "configured")
  const [localConfig, setLocalConfig] = useState({
    measurements: config.measurements || [],
    thicknesses: config.thicknesses || [],
    grades: config.grades || [],
  })

  // Which fields currently have values
  const activeFields = ALL_FIELDS.filter(f => localConfig[f].length > 0)

  // A field is locked if 2 other fields are already configured and this one is empty
  function isFieldLocked(field) {
    return activeFields.length >= 2 && !activeFields.includes(field)
  }

  function onValueAdded(field, value) {
    setLocalConfig(prev => ({
      ...prev,
      [field]: [...prev[field], value]
    }))
  }

  function onValueRemoved(field, value) {
    setLocalConfig(prev => ({
      ...prev,
      [field]: prev[field].filter(v => v !== value)
    }))
  }

  return (
    <div className="border rounded-2xl p-6 bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Package size={20} />
          <h3 className="text-lg font-bold">{config.product_type}</h3>
        </div>
        <span className="text-xs text-neutral-400 dark:text-neutral-500">
          {activeFields.length}/2 fields configured
        </span>
      </div>

      {activeFields.length >= 2 && (
        <p className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-lg px-3 py-2 mb-4">
          Maximum 2 fields can be configured per product type. Remove values from a field to free it up.
        </p>
      )}

      <div className="space-y-4">
        {ALL_FIELDS.map((field) => (
          <ConfigField
            key={field}
            productType={config.product_type}
            field={field}
            values={localConfig[field]}
            locked={isFieldLocked(field)}
            onValueAdded={(value) => onValueAdded(field, value)}
            onValueRemoved={(value) => onValueRemoved(field, value)}
            {...FIELD_LABELS[field]}
          />
        ))}
      </div>
    </div>
  )
}

function ConfigField({ productType, field, values, locked, onValueAdded, onValueRemoved, label, icon: FieldIcon, placeholder }) {
  const [newValue, setNewValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [error, setError] = useState('')

  async function handleAdd(e) {
    e.preventDefault()
    if (!newValue.trim() || locked) return

    setLoading(true)
    setError('')

    const result = await addConfigValue(productType, field, newValue.trim())

    if (result.error) {
      setError(result.error)
    } else {
      onValueAdded(newValue.trim())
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
    } else {
      onValueRemoved(value)
    }
    setRemoving(null)
  }

  return (
    <div className={locked ? 'opacity-50' : ''}>
      <div className="flex items-center gap-2 mb-2">
        {locked ? <Lock size={14} className="text-neutral-400 dark:text-neutral-500" /> : <FieldIcon size={14} className="text-neutral-500 dark:text-neutral-400" />}
        <span className="text-sm font-medium">{label}</span>
        <span className="text-xs text-neutral-400 dark:text-neutral-500">({values.length})</span>
        {locked && <span className="text-xs text-neutral-400 dark:text-neutral-500 italic">— locked (2 fields already in use)</span>}
      </div>

      {/* Current values as chips */}
      <div className="flex flex-wrap gap-2 mb-2">
        {values.map((value) => (
          <span
            key={value}
            className="inline-flex items-center gap-1.5 px-3 py-1 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg text-sm"
          >
            {value}
            <button
              onClick={() => handleRemove(value)}
              disabled={removing === value}
              className="p-1.5 -m-1 text-neutral-400 dark:text-neutral-500 hover:text-red-500 transition-colors disabled:opacity-50"
              title={`Remove ${value}`}
            >
              <X size={14} />
            </button>
          </span>
        ))}
        {values.length === 0 && !locked && (
          <span className="text-sm text-neutral-400 dark:text-neutral-500 italic">None configured</span>
        )}
      </div>

      {/* Add new value — hidden when locked */}
      {!locked && (
        <form onSubmit={handleAdd} className="flex gap-2">
          <input
            type="text"
            value={newValue}
            onChange={(e) => setNewValue(e.target.value)}
            placeholder={placeholder}
            className="flex-1 min-w-0 px-3 py-2 sm:py-1.5 text-base sm:text-sm bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent"
          />
          <button
            type="submit"
            disabled={loading || !newValue.trim()}
            className="inline-flex items-center gap-1 px-3 py-2 sm:py-1.5 text-sm font-medium bg-brand text-brand-contrast rounded-lg hover:bg-brand-dark transition-colors disabled:opacity-50"
          >
            <Plus size={14} />
            Add
          </button>
        </form>
      )}

      {error && (
        <p className="text-red-600 dark:text-red-400 text-xs mt-1">{error}</p>
      )}
    </div>
  )
}
