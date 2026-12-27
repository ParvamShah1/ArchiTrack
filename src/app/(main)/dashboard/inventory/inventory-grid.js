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
 * On a computer the grid sits in a card headed by `title` with `titleAction`
 * beside it; on a phone `phoneFilter` sits between the size chips and the list.
 */
export default function InventoryGrid({ items, measurements, thicknesses, grades, productType, isViewer, stockLevels = null, stockTotals = null, otherNames = null, companyName = '', title = '', titleAction = null, phoneFilter = null }) {
  const [isEditing, setIsEditing] = useState(false)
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

  function savedQuantities() {
    const init = {}
    items.forEach(item => {
      init[itemKey(item)] = { id: item.id, quantity: item.quantity }
    })
    return init
  }

  const [quantities, setQuantities] = useState(savedQuantities)

  // Fresh stock from the server replaces what is shown
  useEffect(() => {
    setQuantities(savedQuantities())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, dims])

  // Other names of an item, shown under it on a phone
  const namesById = useMemo(() => {
    const m = new Map()
    if (!otherNames) return m
    for (const item of items) {
      const names = otherNames[productKey(item)]
      if (names?.length) m.set(item.id, names.join(', '))
    }
    return m
  }, [items, otherNames])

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
    setQuantities(savedQuantities())
    setIsEditing(false)
    setHasChanges(false)
  }

  const editButtons = isViewer ? null : (
    <div className="shrink-0 flex justify-end gap-2">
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

  // Phone: what the list below shows, and the edit button
  const phoneHead = (text) => (
    <div className="flex items-center justify-between gap-3 min-h-10 mb-2.5">
      <p className="section-title min-w-0 break-words">{text}</p>
      {editButtons}
    </div>
  )

  // Computer: card heading
  const cardHead = (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 min-h-[56px] max-md:min-h-[52px] px-5 py-2">
      <h2 className="text-[17px] max-md:text-[15px] font-semibold min-w-0 break-words">{title}</h2>
      <div className="flex items-center gap-4 ml-auto">
        {titleAction}
        {editButtons}
      </div>
    </div>
  )

  const colourNote = stockLevels && <p className="muted px-5 py-4">Red is out of stock, brown is running low.</p>

  // One line of a phone list: "18mm … 68 in stock", or a number box while editing
  const phoneRow = (key, label) => {
    const data = quantities[key]
    const alert = data && alertById.get(data.id)
    return (
      <div key={key} className="row" title={alert?.title}>
        <span className="flex-1 min-w-0 flex flex-col gap-px">
          <span className="row-title">{label}</span>
          {data && namesById.has(data.id) && <span className="row-sub break-words">{namesById.get(data.id)}</span>}
        </span>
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
          <span className="shrink-0 flex flex-col items-end text-right">
            <span className="row-value">{data?.quantity || 0}</span>
            <span className={`text-[15px] max-md:text-[13px] ${alert ? STATUS_TEXT[alert.status] : 'font-semibold muted'}`}>{alert ? (alert.status === 'out' ? 'out of stock' : 'running low') : 'in stock'}</span>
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

    const count = values.length === axis.values.length ? `${axis.values.length} ${axis.label.toLowerCase()}` : `Showing ${values.length} of ${axis.values.length}`

    return (
      <div className="flex flex-col gap-4 md:card md:gap-0 md:min-w-0">
        {phoneFilter && <div className="md:hidden">{phoneFilter}</div>}
        <div className="hidden md:block">{cardHead}</div>
        {many && (
          <div className="flex flex-col gap-3 md:px-5 md:pb-4">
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
        <div className="md:px-5 md:pb-5">
          <div className="md:hidden">{phoneHead(many ? `${companyName}, ${count}` : companyName)}</div>
          {many && <p className="section-title mb-2.5 hidden md:block">{count}</p>}
          {values.length === 0 && <p className="muted py-6">Nothing matches.</p>}
          {values.length > 0 && (
            <>
              <div className="list-card md:hidden">
                {values.map(val => phoneRow(val, val))}
              </div>
              <div className={`hidden md:grid gap-2.5 ${many ? 'md:grid-cols-4 lg:grid-cols-5' : 'md:grid-cols-3 lg:grid-cols-4'}`}>
                {values.map(val => {
                  const data = quantities[val]
                  const alert = data && alertById.get(data.id)
                  return (
                    <div key={val} title={alert?.title} className="min-w-0 rounded-[14px] max-md:rounded-[12px] border border-neutral-200 dark:border-neutral-800 p-3">
                      <div className={`text-[15px] max-md:text-[13px] muted mb-1 ${many ? 'truncate' : 'break-words'}`}>{val}</div>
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
                        <div className={`text-xl max-md:text-[18px] max-md:leading-[1.35] font-semibold tabular-nums ${alert ? STATUS_TEXT[alert.status] : (data?.quantity || 0) > 0 ? '' : 'muted'}`}>{data?.quantity || 0}</div>
                      )}
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>
        {colourNote && <div className="hidden md:block">{colourNote}</div>}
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
    <div className="min-w-0">
      {/* Phone */}
      <div className="md:hidden">
        <p className="section-title mb-2.5">{rowAxis.label}</p>
        <div className="chips mb-4">
          {rowAxis.values.map(row => (
            <button key={row} type="button" onClick={() => setPhoneRowValue(row)} aria-pressed={row === activeRow} className="chip tabular-nums">
              {row}
            </button>
          ))}
        </div>
        {phoneFilter && <div className="mb-4">{phoneFilter}</div>}
        {phoneHead(`${companyName ? `${companyName}, ` : ''}${activeRow}`)}
        <div className="list-card">
          {colAxis.values.map(col => phoneRow(`${activeRow}|${col}`, col))}
        </div>
        <p className="muted text-[15px] max-md:text-[13px] mt-2.5 tabular-nums">{activeRow}: {rowTotal(activeRow)} in stock</p>
      </div>

      {/* Computer */}
      <div className="hidden md:block h-full">
        <div className="card overflow-hidden h-full">
          {cardHead}
          <div className="overflow-x-auto">
            <table className="tbl [&_th]:px-3 [&_td]:px-3 [&_tbody_tr:last-child_td]:border-b">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-white dark:bg-neutral-900">{rowAxis.label}</th>
                  {colAxis.values.map(col => (
                    <th key={col} className="!text-center">{col}</th>
                  ))}
                  <th className="!text-center">Total</th>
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
                        <td key={col} title={alert?.title} className="!text-center">
                          {isEditing ? (
                            <input
                              type="number"
                              min="0"
                              value={data?.quantity || 0}
                              onChange={(e) => handleQuantityChange(key, e.target.value)}
                              aria-label={`${row} ${col} stock`}
                              className="field field-sm w-20 mx-auto text-center tabular-nums"
                            />
                          ) : (
                            <span className={`text-lg max-md:text-[15px] leading-tight ${alert ? STATUS_TEXT[alert.status] : data?.quantity > 0 ? 'font-semibold' : 'muted'}`}>
                              {data?.quantity || 0}
                            </span>
                          )}
                        </td>
                      )
                    })}
                    <td className="!text-center muted">{rowTotal(row)}</td>
                  </tr>
                ))}
                <tr>
                  <td className="font-semibold sticky left-0 z-10 bg-white dark:bg-neutral-900">Total</td>
                  {colAxis.values.map(col => (
                    <td key={col} className="!text-center muted">{colTotal(col)}</td>
                  ))}
                  <td className="!text-center font-semibold">{grandTotal}</td>
                </tr>
              </tbody>
            </table>
          </div>
          {colourNote}
        </div>
      </div>
    </div>
  )
}
