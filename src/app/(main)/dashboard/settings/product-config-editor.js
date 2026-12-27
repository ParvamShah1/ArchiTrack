'use client'

import { useState } from 'react'
import { addConfigValue, removeConfigValue } from '@/app/actions/product-config'
import { X } from 'lucide-react'

const FIELD_LABELS = {
  measurements: { label: 'Sizes in feet', add: 'Add size', placeholder: '8×4' },
  thicknesses: { label: 'Thicknesses', add: 'Add thickness', placeholder: '12mm' },
  grades: { label: 'Grades, colours or types', add: 'Add grade, colour or type', placeholder: 'Pink, H.W' },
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
    <div className="flex flex-col gap-4">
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
      {activeFields.length >= 2 && (
        <p className="muted">
          A product type can use 2 of these 3. To use {FIELD_LABELS[ALL_FIELDS.find(f => !activeFields.includes(f))]?.label.toLowerCase() || 'another'}, remove every value from one of the others first.
        </p>
      )}
    </div>
  )
}

function ConfigField({ productType, field, values, locked, onValueAdded, onValueRemoved, label, add, placeholder }) {
  const [newValue, setNewValue] = useState('')
  const [adding, setAdding] = useState(false)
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
      setAdding(false)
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

  // Not in use because the other two are (the line below the lists says so)
  if (locked) return null

  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="section-title">{label}</h3>
      <div className="list-card">
        {values.map((value) => (
          <div key={value} className="row">
            <span className="flex-1 min-w-0 row-title">{value}</span>
            <button
              type="button"
              onClick={() => handleRemove(value)}
              disabled={removing === value}
              className="btn-icon-plain -mr-2.5 text-neutral-600 dark:text-neutral-400"
              title={`Remove ${value}`}
              aria-label={`Remove ${value}`}
            >
              <X size={20} />
            </button>
          </div>
        ))}
        {adding ? (
          <form onSubmit={handleAdd} className="row gap-2">
            <input
              type="text"
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
              placeholder={placeholder}
              aria-label={add}
              autoFocus
              className="field field-sm flex-1 min-w-0"
            />
            <button type="submit" disabled={loading || !newValue.trim()} className="btn btn-primary btn-sm h-11 shrink-0">
              {loading ? 'Adding…' : 'Add'}
            </button>
            <button type="button" onClick={() => { setAdding(false); setNewValue('') }} aria-label="Cancel" className="btn-icon-plain -mr-2.5">
              <X size={20} />
            </button>
          </form>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="row w-full text-left row-title">{add}</button>
        )}
      </div>

      {error && (
        <p role="alert" className="text-[15px] max-md:text-[13px] status-bad">{error}</p>
      )}
      {notice && (
        <p role="status" className="text-[15px] max-md:text-[13px] status-ok">{notice}</p>
      )}
    </section>
  )
}
