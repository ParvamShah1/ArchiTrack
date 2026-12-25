'use client'

import { useState } from 'react'
import { addConfigValue, removeConfigValue } from '@/app/actions/product-config'
import { Plus, X } from 'lucide-react'
import SettingsRow from './settings-row'

const FIELD_LABELS = {
  measurements: { label: 'Sizes', placeholder: 'e.g. 8×4' },
  thicknesses: { label: 'Thicknesses', placeholder: 'e.g. 12mm' },
  grades: { label: 'Grades, colours or types', placeholder: 'e.g. Pink, H.W' },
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

  function onValueAdded(field, value, orderedValues) {
    setLocalConfig(prev => ({
      ...prev,
      [field]: orderedValues || [...prev[field], value]
    }))
  }

  function onValueRemoved(field, value) {
    setLocalConfig(prev => ({
      ...prev,
      [field]: prev[field].filter(v => v !== value)
    }))
  }

  return (
    <SettingsRow
      title={config.product_type}
      hint={`Sizes, thicknesses and grades for ${config.product_type}. Up to 2 of the 3 can be used; changes apply to every company's grid in every warehouse. ${activeFields.length} of 2 in use.`}
    >
      {activeFields.length >= 2 && (
        <p className="text-[15px] status-warn font-normal mb-3">
          Only 2 can be used per product type. Remove every value from one to free it up.
        </p>
      )}

      <div className="card p-4 md:p-5 flex flex-col gap-5">
        {ALL_FIELDS.map((field) => (
          <ConfigField
            key={field}
            productType={config.product_type}
            field={field}
            values={localConfig[field]}
            locked={isFieldLocked(field)}
            onValueAdded={(value, ordered) => onValueAdded(field, value, ordered)}
            onValueRemoved={(value) => onValueRemoved(field, value)}
            {...FIELD_LABELS[field]}
          />
        ))}
      </div>
    </SettingsRow>
  )
}

function ConfigField({ productType, field, values, locked, onValueAdded, onValueRemoved, label, placeholder }) {
  const [newValue, setNewValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function handleAdd(e) {
    e.preventDefault()
    if (!newValue.trim() || locked) return

    setLoading(true)
    setError('')
    setNotice('')

    const result = await addConfigValue(productType, field, newValue.trim())

    if (result.error) {
      setError(result.error)
    } else {
      onValueAdded(newValue.trim(), result.values)
      setNewValue('')
      if (result.warning) {
        setError(result.warning)
      } else if (result.added > 0) {
        setNotice(`Added to ${result.companies} ${result.companies === 1 ? 'company' : 'companies'} in inventory (${result.added} new rows).`)
      }
    }
    setLoading(false)
  }

  async function handleRemove(value) {
    setRemoving(value)
    setError('')
    setNotice('')

    const result = await removeConfigValue(productType, field, value)

    if (result.error) {
      setError(result.error)
    } else {
      onValueRemoved(value)
      if (result.warning) {
        setError(result.warning)
      } else if (result.retained > 0) {
        setNotice(`Removed from settings. ${result.retained} inventory ${result.retained === 1 ? 'row' : 'rows'} across ${result.retainedCompanies} ${result.retainedCompanies === 1 ? 'company' : 'companies'} still hold stock or are on a challan and were kept.`)
      } else if (result.deleted > 0) {
        setNotice(`Removed from inventory (${result.deleted} empty rows deleted).`)
      }
    }
    setRemoving(null)
  }

  return (
    <div className={locked ? 'opacity-50' : ''}>
      <h3 className="section-title mb-2">
        {label} <span className="tabular-nums">({values.length})</span>
        {locked && ' · locked, 2 already in use'}
      </h3>

      {/* Current values as chips */}
      <div className="flex flex-wrap gap-2 mb-2">
        {values.map((value) => (
          <span
            key={value}
            className="inline-flex items-center h-11 pl-4 pr-1 rounded-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 font-semibold"
          >
            {value}
            <button
              onClick={() => handleRemove(value)}
              disabled={removing === value}
              className="grid place-items-center w-10 h-10 rounded-full text-neutral-600 dark:text-neutral-400 hover:text-red-700 dark:hover:text-red-400 transition-colors disabled:opacity-50"
              title={`Remove ${value}`}
              aria-label={`Remove ${value}`}
            >
              <X size={18} />
            </button>
          </span>
        ))}
        {values.length === 0 && !locked && (
          <span className="text-[15px] muted">None yet</span>
        )}
      </div>

      {/* Add new value — hidden when locked */}
      {!locked && (
        <form onSubmit={handleAdd} className="flex items-center gap-2">
          <input
            type="text"
            value={newValue}
            onChange={(e) => setNewValue(e.target.value)}
            placeholder={placeholder}
            aria-label={`Add to ${label.toLowerCase()}`}
            className="field field-sm flex-1 min-w-0 md:max-w-xs"
          />
          <button
            type="submit"
            disabled={loading || !newValue.trim()}
            className="btn btn-primary btn-sm h-11 shrink-0"
          >
            <Plus size={18} />
            Add
          </button>
        </form>
      )}

      {error && (
        <p role="alert" className="text-[15px] status-bad mt-1.5">{error}</p>
      )}
      {notice && (
        <p role="status" className="text-[15px] status-ok mt-1.5">{notice}</p>
      )}
    </div>
  )
}
