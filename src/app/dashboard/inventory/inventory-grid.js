'use client'

import { useState, useEffect, useMemo } from 'react'
import { updateInventoryItem } from '@/app/actions/inventory'
import { useRouter } from 'next/navigation'
import { Search } from 'lucide-react'
import { getInventoryDims } from '@/lib/inventory-dims'
import { productKey } from '@/lib/item-name-key'
import { stockStatus, formatQty } from '@/lib/stock-levels'

// Stock alerts: cell colours for tracked items (total over all warehouses)
const STATUS_CELL = { out: 'bg-red-50 dark:bg-red-500/10', low: 'bg-amber-50 dark:bg-amber-500/10' }
const STATUS_TEXT = { out: 'text-red-600 dark:text-red-400', low: 'text-amber-600 dark:text-amber-400' }

/**
 * Detects which 2 dimensions are configured from items and renders a rows × columns grid.
 * Possible axes: measurement, thickness, grade.
 * If only 1 dimension → simple card grid.
 * If 2 dimensions → table with rows × columns.
 */
export default function InventoryGrid({ items, measurements, thicknesses, grades, productType, isViewer, stockLevels = null, stockTotals = null }) {
  const [isEditing, setIsEditing] = useState(false)
  const [quantities, setQuantities] = useState({})
  const [hasChanges, setHasChanges] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  // Card view search / filter / sort (shown when a company has many values,
  // e.g. 80 design codes as grades)
  const [query, setQuery] = useState('')
  const [show, setShow] = useState('all') // all | in | low | out
  const [sortBy, setSortBy] = useState('name') // name | stock
  const router = useRouter()

  const dims = useMemo(
    () => getInventoryDims(items, { measurements, thicknesses, grades }),
    [items, measurements, thicknesses, grades]
  )

  // Low / out-of-stock status per item id (only with stock alerts on and a level set)
  const alertById = useMemo(() => {
    const m = new Map()
    if (!stockLevels) return m
    for (const item of items) {
      const k = productKey(item)
      const level = stockLevels[k]
      const total = stockTotals?.[k] ?? item.quantity
      const status = stockStatus(total, level)
      if (status) {
        m.set(item.id, {
          status,
          title: `${status === 'out' ? 'Out of stock' : 'Low stock'}: ${formatQty(total)} in stock (all warehouses), level ${formatQty(level)}`,
        })
      }
    }
    return m
  }, [items, stockLevels, stockTotals])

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

    const many = axis.values.length > 12
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const loose = query.replace(/\s+/g, '').toLowerCase()
    let values = axis.values.filter(val => {
      if (!many) return true
      const v = String(val).toLowerCase()
      if (words.length && !(words.every(w => v.includes(w)) || (loose && v.replace(/\s+/g, '').includes(loose)))) return false
      const data = quantities[val]
      if (show === 'in') return (data?.quantity || 0) > 0
      if (show === 'low' || show === 'out') return alertById.get(data?.id)?.status === show
      return true
    })
    if (many && sortBy === 'stock') {
      values = [...values].sort((a, b) => (quantities[a]?.quantity || 0) - (quantities[b]?.quantity || 0))
    }

    return (
      <div>
        {editButtons}
        {many && (
          <div className="flex flex-col lg:flex-row lg:items-center gap-3 mb-4">
            <div className="relative flex-1">
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${axis.label.toLowerCase()}…`}
                className="w-full pl-10 pr-3 py-2.5 text-base border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-brand"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {[
                ['all', 'All'],
                ['in', 'In stock'],
                ...(stockLevels ? [['low', 'Low'], ['out', 'Out of stock']] : []),
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setShow(key)}
                  className={`px-3 min-h-[40px] rounded-lg text-sm font-medium border transition-colors ${
                    show === key
                      ? 'bg-brand text-brand-contrast border-brand'
                      : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5'
                  }`}
                >
                  {label}
                </button>
              ))}
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort"
                className="px-3 min-h-[40px] text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
              >
                <option value="name">Sort: {axis.label}</option>
                <option value="stock">Sort: lowest stock</option>
              </select>
            </div>
          </div>
        )}
        {many && (
          <p className="text-sm text-neutral-500 mb-3">
            {values.length === axis.values.length ? `${axis.values.length} ${axis.label.toLowerCase()}` : `Showing ${values.length} of ${axis.values.length}`}
          </p>
        )}
        {values.length === 0 && <p className="text-center text-neutral-500 py-8">Nothing matches</p>}
        <div className={many ? 'grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8 gap-2' : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3'}>
          {values.map(val => {
            const data = quantities[val]
            const alert = data && alertById.get(data.id)
            return (
              <div key={val} title={alert?.title} className={`border border-neutral-200 dark:border-neutral-800 rounded-lg ${many ? 'p-2.5' : 'p-3'} ${alert ? STATUS_CELL[alert.status] : ''}`}>
                <div className={`${many ? 'text-xs mb-1 truncate' : 'text-sm mb-2'} font-medium text-neutral-600 dark:text-neutral-400`}>{val}</div>
                {isEditing ? (
                  <input
                    type="number"
                    min="0"
                    value={data?.quantity || 0}
                    onChange={(e) => handleQuantityChange(val, e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                ) : (
                  <div className={`${many ? 'text-xl' : 'text-2xl'} font-bold ${alert ? STATUS_TEXT[alert.status] : 'text-brand'}`}>{data?.quantity || 0}</div>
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
                  const alert = data && alertById.get(data.id)
                  return (
                    <td key={col} title={alert?.title} className={`p-4 text-center border-b border-neutral-200 dark:border-neutral-800 ${alert ? STATUS_CELL[alert.status] : ''}`}>
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          value={data?.quantity || 0}
                          onChange={(e) => handleQuantityChange(key, e.target.value)}
                          className="w-20 px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg text-center focus:outline-none focus:ring-2 focus:ring-brand"
                        />
                      ) : (
                        <span className={`font-semibold text-lg ${alert ? STATUS_TEXT[alert.status] : data?.quantity > 0 ? 'text-neutral-900 dark:text-neutral-100' : 'text-neutral-400 dark:text-neutral-500'}`}>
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
