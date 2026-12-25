'use client'

import { useState, useEffect, useMemo } from 'react'
import { updateInventoryItem } from '@/app/actions/inventory'
import { useRouter } from 'next/navigation'
import { Search } from 'lucide-react'
import { getInventoryDims } from '@/lib/inventory-dims'
import { productKey } from '@/lib/item-name-key'
import { stockStatus, formatQty } from '@/lib/stock-levels'

// Stock alerts: number colours for tracked items (total over all warehouses)
const STATUS_TEXT = { out: 'status-bad', low: 'status-warn' }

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
  // Phone, two dimensions: which row (size) is open
  const [phoneRowValue, setPhoneRowValue] = useState(null)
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

  const editButtons = isViewer ? null : (
    <div className="flex justify-end gap-2 mb-3">
      {!isEditing ? (
        <button type="button" onClick={() => setIsEditing(true)} className="btn btn-secondary btn-sm">
          Edit stock
        </button>
      ) : (
        <>
          <button type="button" onClick={handleCancel} className="btn btn-secondary btn-sm">
            Cancel
          </button>
          <button type="button" onClick={handleSave} disabled={!hasChanges || isSaving} className="btn btn-primary btn-sm">
            {isSaving ? 'Saving…' : 'Save'}
          </button>
        </>
      )}
    </div>
  )

  // One line of a phone list: "18mm … 68 in stock", or a number box while editing
  const phoneRow = (key, label) => {
    const data = quantities[key]
    const alert = data && alertById.get(data.id)
    return (
      <div key={key} className="row" title={alert?.title}>
        <span className="row-title flex-1 min-w-0">{label}</span>
        {isEditing ? (
          <input
            type="number"
            inputMode="numeric"
            min="0"
            value={data?.quantity || 0}
            onChange={(e) => handleQuantityChange(key, e.target.value)}
            aria-label={`${label} stock`}
            className="field field-sm w-24 text-right tabular-nums"
          />
        ) : (
          <span className="shrink-0 text-right">
            <span className={`row-value ${alert ? STATUS_TEXT[alert.status] : ''}`}>{data?.quantity || 0}</span>
            <span className="row-sub"> {alert ? (alert.status === 'out' ? 'out of stock' : 'running low') : 'in stock'}</span>
          </span>
        )}
      </div>
    )
  }

  // Only 1 dimension: a list on a phone, a grid of cards on a computer
  if (dims.length <= 1) {
    const axis = dims[0]
    if (!axis) return <p className="muted py-6">No stock items yet.</p>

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
          <div className="flex flex-col gap-3 mb-3">
            <label className="search">
              <Search size={20} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${axis.label.toLowerCase()}`}
                aria-label={`Search ${axis.label.toLowerCase()}`}
              />
            </label>
            <div className="flex flex-col md:flex-row md:items-center gap-3">
              <div className="chips md:flex-1">
                {[
                  ['all', 'All'],
                  ['in', 'In stock'],
                  ...(stockLevels ? [['low', 'Low'], ['out', 'Out of stock']] : []),
                ].map(([key, label]) => (
                  <button key={key} type="button" onClick={() => setShow(key)} aria-pressed={show === key} className="chip">
                    {label}
                  </button>
                ))}
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort"
                className="field field-sm md:w-56"
              >
                <option value="name">Sort by {axis.label.toLowerCase()}</option>
                <option value="stock">Sort by lowest stock</option>
              </select>
            </div>
          </div>
        )}
        {many && (
          <p className="section-title mb-2.5">
            {values.length === axis.values.length ? `${axis.values.length} ${axis.label.toLowerCase()}` : `Showing ${values.length} of ${axis.values.length}`}
          </p>
        )}
        {values.length === 0 && <p className="muted py-6">Nothing matches.</p>}
        {values.length > 0 && (
          <>
            <div className="list-card md:hidden">
              {values.map(val => phoneRow(val, val))}
            </div>
            <div className={`hidden md:grid gap-3 ${many ? 'md:grid-cols-6 xl:grid-cols-8' : 'md:grid-cols-5'}`}>
              {values.map(val => {
                const data = quantities[val]
                const alert = data && alertById.get(data.id)
                return (
                  <div key={val} title={alert?.title} className={`card rounded-xl ${many ? 'p-2.5' : 'p-3.5'}`}>
                    <div className={`${many ? 'text-sm truncate' : 'text-[15px]'} muted mb-1`}>{val}</div>
                    {isEditing ? (
                      <input
                        type="number"
                        min="0"
                        value={data?.quantity || 0}
                        onChange={(e) => handleQuantityChange(val, e.target.value)}
                        aria-label={`${val} stock`}
                        className="field field-sm tabular-nums"
                      />
                    ) : (
                      <div className={`${many ? 'text-xl' : 'text-2xl'} font-semibold tabular-nums ${alert ? STATUS_TEXT[alert.status] : (data?.quantity || 0) > 0 ? '' : 'muted'}`}>{data?.quantity || 0}</div>
                    )}
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>
    )
  }

  // 2 dimensions (first = rows, second = columns): on a phone pick a row with
  // chips and see its columns as a list; on a computer the whole table.
  const rowAxis = dims[0]
  const colAxis = dims[1]
  const activeRow = rowAxis.values.includes(phoneRowValue) ? phoneRowValue : rowAxis.values[0]
  const qtyAt = (row, col) => quantities[`${row}|${col}`]?.quantity || 0
  const rowTotal = row => colAxis.values.reduce((sum, col) => sum + qtyAt(row, col), 0)
  const colTotal = col => rowAxis.values.reduce((sum, row) => sum + qtyAt(row, col), 0)
  const grandTotal = rowAxis.values.reduce((sum, row) => sum + rowTotal(row), 0)

  return (
    <div>
      {/* Phone */}
      <div className="md:hidden">
        <p className="section-title mb-2">{rowAxis.label}</p>
        <div className="chips mb-4">
          {rowAxis.values.map(row => (
            <button key={row} type="button" onClick={() => setPhoneRowValue(row)} aria-pressed={row === activeRow} className="chip tabular-nums">
              {row}
            </button>
          ))}
        </div>
        {editButtons}
        <div className="list-card">
          {colAxis.values.map(col => phoneRow(`${activeRow}|${col}`, col))}
        </div>
        <p className="muted text-[15px] mt-2.5 tabular-nums">{activeRow}: {rowTotal(activeRow)} in stock</p>
      </div>

      {/* Computer */}
      <div className="hidden md:block">
        {editButtons}
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-white dark:bg-neutral-900">{rowAxis.label}</th>
                  {colAxis.values.map(col => (
                    <th key={col} className="num">{col}</th>
                  ))}
                  <th className="num">Total</th>
                </tr>
              </thead>
              <tbody>
                {rowAxis.values.map(row => (
                  <tr key={row}>
                    <td className="font-semibold whitespace-nowrap sticky left-0 z-10 bg-white dark:bg-neutral-900">{row}</td>
                    {colAxis.values.map(col => {
                      const key = `${row}|${col}`
                      const data = quantities[key]
                      const alert = data && alertById.get(data.id)
                      return (
                        <td key={col} title={alert?.title} className="num">
                          {isEditing ? (
                            <input
                              type="number"
                              min="0"
                              value={data?.quantity || 0}
                              onChange={(e) => handleQuantityChange(key, e.target.value)}
                              aria-label={`${row} ${col} stock`}
                              className="field field-sm w-20 ml-auto text-right tabular-nums"
                            />
                          ) : (
                            <span className={`font-semibold ${alert ? STATUS_TEXT[alert.status] : data?.quantity > 0 ? '' : 'muted font-normal'}`}>
                              {data?.quantity || 0}
                            </span>
                          )}
                        </td>
                      )
                    })}
                    <td className="num font-semibold">{rowTotal(row)}</td>
                  </tr>
                ))}
                <tr>
                  <td className="font-semibold sticky left-0 z-10 bg-white dark:bg-neutral-900">Total</td>
                  {colAxis.values.map(col => (
                    <td key={col} className="num font-semibold">{colTotal(col)}</td>
                  ))}
                  <td className="num font-semibold">{grandTotal}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        {stockLevels && <p className="muted text-[15px] mt-2.5">Red is out of stock, brown is running low.</p>}
      </div>
    </div>
  )
}
