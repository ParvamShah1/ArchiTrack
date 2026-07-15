'use client'

import { useState, useEffect, useMemo } from 'react'
import { updateInventoryItem } from '@/app/actions/inventory'
import { useRouter } from 'next/navigation'

/**
 * Detects which 2 dimensions are configured from items and renders a rows × columns grid.
 * Possible axes: measurement, thickness, grade.
 * If only 1 dimension → simple card grid.
 * If 2 dimensions → table with rows × columns.
 */
export default function InventoryGrid({ items, measurements, thicknesses, grades, productType, isViewer }) {
  const [isEditing, setIsEditing] = useState(false)
  const [quantities, setQuantities] = useState({})
  const [hasChanges, setHasChanges] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const router = useRouter()

  // Order axis values by product_config (user-entered order), then append any
  // item-only values that aren't in config (e.g. legacy inventory after config edit).
  const dims = useMemo(() => {
    function orderedValues(field, configOrder) {
      const inItems = new Set(items.filter(i => i[field]).map(i => i[field]))
      const ordered = (configOrder || []).filter(v => inItems.has(v))
      const extras = [...inItems].filter(v => !(configOrder || []).includes(v))
      return [...ordered, ...extras]
    }

    const dimDefs = [
      { field: 'measurement', label: 'Size', config: measurements },
      { field: 'grade', label: 'Grade', config: grades },
      { field: 'thickness', label: 'Thickness', config: thicknesses },
    ]

    // Axes come from product settings: a dimension only becomes a grid axis
    // when it has values configured there. Values that exist only on items are
    // NOT an axis by themselves — e.g. the 8×4 stored on MDF rows purely for
    // sqft rate calculation on challans must not reshape the grid.
    let axes = dimDefs
      .filter(d => (d.config || []).length > 0)
      .map(d => ({ field: d.field, label: d.label, values: orderedValues(d.field, d.config) }))
      .filter(a => a.values.length > 0)

    // Legacy fallback: nothing configured at all → derive axes from the items
    // so old data stays visible.
    if (axes.length === 0) {
      axes = dimDefs
        .map(d => ({ field: d.field, label: d.label, values: orderedValues(d.field, d.config) }))
        .filter(a => a.values.length > 0)
    }

    // The table renders at most 2 axes; item keys must match the rendered
    // cells, so drop the least-informative axis (fewest distinct values) if
    // more are configured.
    while (axes.length > 2) {
      let minIdx = 0
      axes.forEach((a, i) => { if (a.values.length < axes[minIdx].values.length) minIdx = i })
      axes.splice(minIdx, 1)
    }

    return axes
  }, [items, measurements, thicknesses, grades])

  // Build a key for each item based on its dimension values
  function itemKey(item) {
    return dims.map(d => item[d.field] || '').join('|')
  }

  // Initialize quantities
  useEffect(() => {
    const init = {}
    items.forEach(item => {
      init[itemKey(item)] = { id: item.id, quantity: item.quantity }
    })
    setQuantities(init)
  }, [items, dims])

  const handleQuantityChange = (key, newQuantity) => {
    setQuantities(prev => ({
      ...prev,
      [key]: { ...prev[key], quantity: parseInt(newQuantity) || 0 }
    }))
    setHasChanges(true)
  }

  const handleSave = async () => {
    setIsSaving(true)
    for (const [key, data] of Object.entries(quantities)) {
      const originalItem = items.find(item => item.id === data.id)
      if (originalItem && originalItem.quantity !== data.quantity) {
        const formData = new FormData()
        formData.append('product_type', originalItem.product_type)
        formData.append('quantity', data.quantity.toString())
        formData.append('notes', originalItem.notes || '')
        if (originalItem.company_id) formData.append('company_id', originalItem.company_id)
        if (originalItem.grade) formData.append('grade', originalItem.grade)
        if (originalItem.measurement) formData.append('measurement', originalItem.measurement)
        if (originalItem.thickness) formData.append('thickness', originalItem.thickness)
        await updateInventoryItem(data.id, formData)
      }
    }
    setIsSaving(false)
    setIsEditing(false)
    setHasChanges(false)
    router.refresh()
  }

  const handleCancel = () => {
    const init = {}
    items.forEach(item => {
      init[itemKey(item)] = { id: item.id, quantity: item.quantity }
    })
    setQuantities(init)
    setIsEditing(false)
    setHasChanges(false)
  }

  const editButtons = (
    <div className="flex justify-end gap-2 mb-4">
      {isViewer ? null : !isEditing ? (
        <button
          onClick={() => setIsEditing(true)}
          className="px-4 py-2 bg-brand text-brand-contrast rounded-lg hover:bg-brand-dark transition-colors"
        >
          Edit
        </button>
      ) : (
        <>
          <button
            onClick={handleCancel}
            className="px-4 py-2 bg-neutral-200 dark:bg-neutral-700 hover:bg-neutral-300 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!hasChanges || isSaving}
            className="px-4 py-2 bg-brand text-brand-contrast rounded-lg hover:bg-brand-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving ? 'Saving...' : 'Save Changes'}
          </button>
        </>
      )}
    </div>
  )

  // Only 1 dimension → simple card grid
  if (dims.length <= 1) {
    const axis = dims[0]
    if (!axis) return <p className="text-neutral-500 dark:text-neutral-400 text-center py-8">No inventory items</p>

    return (
      <div>
        {editButtons}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
          {axis.values.map(val => {
            const data = quantities[val]
            return (
              <div key={val} className="border border-neutral-200 dark:border-neutral-800 rounded-lg p-3">
                <div className="text-sm font-medium text-neutral-600 dark:text-neutral-400 mb-2">{val}</div>
                {isEditing ? (
                  <input
                    type="number"
                    min="0"
                    value={data?.quantity || 0}
                    onChange={(e) => handleQuantityChange(val, e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                ) : (
                  <div className="text-2xl font-bold text-brand">{data?.quantity || 0}</div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  // 2 dimensions → table (first dim = rows, second dim = columns)
  const rowAxis = dims[0]
  const colAxis = dims[1]

  return (
    <div>
      {editButtons}
      <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className="bg-neutral-100 dark:bg-neutral-800 p-4 text-left font-semibold border-b border-neutral-200 dark:border-neutral-800 whitespace-nowrap sticky left-0 z-10">
                {rowAxis.label}
              </th>
              {colAxis.values.map(col => (
                <th key={col} className="bg-neutral-100 dark:bg-neutral-800 p-4 text-center font-semibold border-b border-neutral-200 dark:border-neutral-800 whitespace-nowrap">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rowAxis.values.map((row, idx) => (
              <tr key={row} className={idx % 2 === 0 ? 'bg-white dark:bg-neutral-900' : 'bg-neutral-50 dark:bg-neutral-900'}>
                <td className="p-4 font-medium border-b border-neutral-200 dark:border-neutral-800 sticky left-0 z-10 bg-inherit">
                  {row}
                </td>
                {colAxis.values.map(col => {
                  const key = `${row}|${col}`
                  const data = quantities[key]
                  return (
                    <td key={col} className="p-4 text-center border-b border-neutral-200 dark:border-neutral-800">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          value={data?.quantity || 0}
                          onChange={(e) => handleQuantityChange(key, e.target.value)}
                          className="w-20 px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg text-center focus:outline-none focus:ring-2 focus:ring-brand"
                        />
                      ) : (
                        <span className={`font-semibold text-lg ${data?.quantity > 0 ? 'text-neutral-900 dark:text-neutral-100' : 'text-neutral-400 dark:text-neutral-500'}`}>
                          {data?.quantity || 0}
                        </span>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
