'use client'

import { useState, useEffect, useRef } from 'react'
import { Download } from 'lucide-react'
import { Figure, FactRow } from './reports/overview/bits'
import { periodField } from './reports/overview/period-select'
import {
  getProductsByCompany,
  getProductsByGrade,
  getProductSales,
  getSalesByType,
  getSalesByCompany,
  getSalesByBoardGrade,
  getGradesByType,
  getSalesByItem,
} from '@/app/actions/reports'
import {
  istToday,
  istDaysAgo,
  istStartOfMonth,
  istStartOfPrevMonth,
  istEndOfPrevMonth,
} from '@/lib/ist'

const GRADE_TYPES = ['MDF', 'Flexi']
const ITEM_LIMIT = 300
const LINE_LIMIT = 500
const qtyFmt = (n) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })
// Paise only when there are any
const moneyFmt = (n) => {
  const v = Math.round(Number(n || 0) * 100) / 100
  return `₹${v.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`
}

const PERIODS = [
  { key: 'this_month', label: 'This month' },
  { key: 'last_7_days', label: 'Last 7 days' },
  { key: 'last_month', label: 'Last month' },
  { key: 'custom', label: 'Custom' },
]
const VIEWS = [
  { key: 'items', label: 'By item' },
  { key: 'challans', label: 'Challan list' },
]

// Sales report on the Overview page, and its own screen on a phone
// (owner/manager). Filters: product type,
// company (or grade for MDF/Flexi) and one product, each with "All". Two
// views of the same sales: "By item" (quantity sold per item, highest first,
// with an Excel download) and "Challan list" (every challan line).
export default function SalesReports({ productTypes, companies }) {
  const [view, setView] = useState('items') // 'items' | 'challans'
  const [selectedType, setSelectedType] = useState('') // '' = all
  const [selectedCategory, setSelectedCategory] = useState('') // company id or grade; '' = all
  const [availableCategories, setAvailableCategories] = useState(companies)
  const [products, setProducts] = useState([])
  const [selectedProduct, setSelectedProduct] = useState('') // '' = all
  const [itemData, setItemData] = useState(null)
  const [salesData, setSalesData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  // Big date ranges can have thousands of items: draw the top ones until asked
  const [showAllItems, setShowAllItems] = useState(false)
  const [showAllLines, setShowAllLines] = useState(false)
  const request = useRef(0)

  const [dateRange, setDateRange] = useState('this_month')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')

  const isGradeBased = GRADE_TYPES.includes(selectedType)

  function chooseType(type) {
    setSelectedType(type)
    setSelectedCategory('')
    setSelectedProduct('')
    setProducts([])
    if (!type) setAvailableCategories(companies)
    else if (GRADE_TYPES.includes(type)) {
      setAvailableCategories([])
      getGradesByType(type).then(r => setAvailableCategories((r.data || []).map(g => ({ id: g, name: g }))))
    } else setAvailableCategories(companies.filter(c => c.product_type === type))
  }

  // With all types on screen, two companies can share a name: add the type
  function categoryLabel(option) {
    const twin = !selectedType && availableCategories.some(c => c.id !== option.id && c.name === option.name)
    return twin ? `${option.name}, ${option.product_type}` : option.name
  }

  function chooseCategory(id) {
    setSelectedCategory(id)
    setSelectedProduct('')
    setProducts([])
    if (!id) return
    const load = isGradeBased ? getProductsByGrade(id) : getProductsByCompany(id)
    load.then(r => setProducts(r?.data || []))
  }

  function getDateRange() {
    switch (dateRange) {
      case 'last_7_days': return { startDate: istDaysAgo(7), endDate: istToday() }
      case 'this_month': return { startDate: istStartOfMonth(), endDate: istToday() }
      case 'last_month': return { startDate: istStartOfPrevMonth(), endDate: istEndOfPrevMonth() }
      case 'custom': return { startDate: customStart || null, endDate: customEnd || null }
      default: return { startDate: null, endDate: null }
    }
  }

  // Load the open view whenever a filter or the dates change
  useEffect(() => {
    const id = ++request.current
    const { startDate, endDate } = getDateRange()
    const filters = {
      productType: selectedType || null,
      companyId: !isGradeBased && selectedCategory ? selectedCategory : null,
      grade: isGradeBased && selectedCategory ? selectedCategory : null,
      inventoryId: selectedProduct || null,
    }
    async function load() {
      setLoading(true)
      setError('')
      let result
      if (view === 'items') {
        result = await getSalesByItem({ ...filters, startDate, endDate })
        if (id === request.current) { setItemData(result); setShowAllItems(false) }
      } else {
        if (filters.inventoryId) result = await getProductSales(filters.inventoryId, startDate, endDate)
        else if (filters.companyId) result = await getSalesByCompany(filters.companyId, startDate, endDate)
        else if (filters.grade) result = await getSalesByBoardGrade(filters.grade, startDate, endDate)
        else result = await getSalesByType(filters.productType, startDate, endDate)
        if (id === request.current) { setSalesData(result); setShowAllLines(false) }
      }
      if (id !== request.current) return
      setError(result?.error || '')
      setLoading(false)
    }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, selectedType, selectedCategory, selectedProduct, dateRange, customStart, customEnd])

  function getProductLabel(product) {
    // Whatever the item has: grade (MDF/Flexi and custom types), size, thickness
    const clean = v => (v && v !== 'null' ? v : '')
    const size = [clean(product.measurement), clean(product.thickness)].filter(Boolean).join(' × ')
    return [clean(product.grade), size].filter(Boolean).join(' · ') || 'Item'
  }

  // "By item" rows grouped by product type (when all types are shown),
  // biggest type first, each with its subtotal
  const groups = (() => {
    const items = itemData?.items || []
    if (selectedType) return [{ type: selectedType, items, quantity: itemData?.totalQuantity || 0, amount: itemData?.totalRevenue || 0 }]
    const map = new Map()
    for (const it of items) {
      const g = map.get(it.productType) || { type: it.productType, items: [], quantity: 0, amount: 0 }
      g.items.push(it)
      g.quantity += it.quantity
      g.amount += it.amount
      map.set(it.productType, g)
    }
    return [...map.values()].sort((a, b) => b.quantity - a.quantity)
  })()

  // Rows drawn on screen: the top ITEM_LIMIT by quantity (all of them in Excel)
  const itemCount = itemData?.items?.length || 0
  const limited = !showAllItems && itemCount > ITEM_LIMIT
  const shownKeys = limited ? new Set(itemData.items.slice(0, ITEM_LIMIT).map(it => it.key)) : null
  const shownGroups = limited
    ? groups.map(g => ({ ...g, items: g.items.filter(it => shownKeys.has(it.key)) })).filter(g => g.items.length)
    : groups

  async function downloadExcel() {
    if (!itemData?.items?.length) return
    const XLSX = await import('xlsx')
    const { startDate, endDate } = getDateRange()
    const rows = []
    for (const g of groups) {
      for (const it of g.items) {
        rows.push({ 'Product type': it.productType, Item: it.name, 'Qty sold': it.quantity, Challans: it.challans, Amount: it.amount })
      }
    }
    rows.push({ 'Product type': 'Total', Item: '', 'Qty sold': itemData.totalQuantity, Challans: '', Amount: itemData.totalRevenue })
    const sheet = XLSX.utils.json_to_sheet(rows)
    sheet['!cols'] = [{ wch: 22 }, { wch: 40 }, { wch: 10 }, { wch: 10 }, { wch: 14 }]
    const book = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(book, sheet, 'Sales by item')
    const range = [startDate || 'start', endDate || 'today'].join('_to_')
    XLSX.writeFile(book, `sales-by-item_${range}.xlsx`)
  }

  const current = view === 'items' ? itemData : salesData
  const totalQuantity = current?.totalQuantity || 0
  const totalRevenue = current?.totalRevenue || 0
  const hasRows = view === 'items' ? (itemData?.items?.length || 0) > 0 : (salesData?.data?.length || 0) > 0

  const ready = !loading && !error && current
  const lines = view === 'challans' && hasRows
    ? (showAllLines ? salesData.data : salesData.data.slice(0, LINE_LIMIT))
    : []
  const lineDate = (sale) => (sale.challan?.date ? new Date(sale.challan.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' }) : '-')
  const excelButton = (extra) => (
    <button type="button" onClick={downloadExcel} disabled={loading || !hasRows} className={`btn ${extra}`}>
      <Download size={18} className="hidden md:block" /> Download Excel
    </button>
  )

  return (
    <div className="flex flex-col gap-4">
      {/* The figure */}
      <Figure label="Total before GST" value={ready ? moneyFmt(totalRevenue) : '—'} />

      {/* Dates */}
      <div className="md:hidden">
        <label htmlFor="sr-period" className="field-label">Period</label>
        <select id="sr-period" value={dateRange} onChange={(e) => setDateRange(e.target.value)} className={periodField}>
          {PERIODS.map(opt => <option key={opt.key} value={opt.key}>{opt.label}</option>)}
        </select>
      </div>
      <div className="tabs hidden md:flex" role="group" aria-label="Period">
        {PERIODS.map(opt => (
          <button key={opt.key} type="button" className="tab" aria-pressed={dateRange === opt.key} onClick={() => setDateRange(opt.key)}>
            {opt.label}
          </button>
        ))}
      </div>
      {dateRange === 'custom' && (
        <div className="grid grid-cols-2 gap-3 md:max-w-md">
          <div>
            <label htmlFor="sr-from" className="field-label">From</label>
            <input id="sr-from" type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="field" />
          </div>
          <div>
            <label htmlFor="sr-to" className="field-label">To</label>
            <input id="sr-to" type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="field" />
          </div>
        </div>
      )}

      {/* Product type */}
      <section className="flex flex-col gap-2.5">
      <h3 className="section-title">Product type</h3>
      <div className="chips" role="group" aria-label="Product type">
        <button type="button" className="chip" aria-pressed={!selectedType} onClick={() => chooseType('')}>All types</button>
        {productTypes.map(type => (
          <button key={type} type="button" className="chip" aria-pressed={selectedType === type} onClick={() => chooseType(type)}>
            {type}
          </button>
        ))}
      </div>
      </section>

      {/* Company, or grade for MDF / Flexi */}
      {availableCategories.length > 0 && (
        <section className="flex flex-col gap-2.5">
        <h3 className="section-title">{isGradeBased ? `${selectedType} type` : 'Company'}</h3>
        <div className="chips-scroll md:max-h-[184px] md:overflow-y-auto" role="group" aria-label={isGradeBased ? `${selectedType} type` : 'Company'}>
          <button type="button" className="chip" aria-pressed={!selectedCategory} onClick={() => chooseCategory('')}>
            {isGradeBased ? `All ${selectedType} types` : 'All companies'}
          </button>
          {availableCategories.map(option => (
            <button key={option.id} type="button" className="chip" aria-pressed={String(selectedCategory) === String(option.id)} onClick={() => chooseCategory(option.id)}>
              {categoryLabel(option)}
            </button>
          ))}
        </div>
        </section>
      )}

      {/* One product */}
      {selectedCategory && products.length > 0 && (
        <div className="md:max-w-md">
          <label htmlFor="sr-product" className="field-label">Product</label>
          <select id="sr-product" value={selectedProduct} onChange={(e) => setSelectedProduct(e.target.value)} className="field">
            <option value="">All items</option>
            {products.map(product => <option key={product.id} value={product.id}>{getProductLabel(product)}</option>)}
          </select>
        </div>
      )}

      {ready && (
        <div className="list-card md:max-w-md">
          <FactRow label="Total quantity" value={qtyFmt(totalQuantity)} />
          {view === 'items' && <FactRow label="Items sold" value={qtyFmt(itemCount)} />}
        </div>
      )}

      {/* View switch */}
      <div className="flex items-center justify-between gap-3">
        <div className="tabs flex-1 min-w-0" role="group" aria-label="View">
          {VIEWS.map(opt => (
            <button key={opt.key} type="button" className="tab" aria-pressed={view === opt.key} onClick={() => setView(opt.key)}>
              {opt.label}
            </button>
          ))}
        </div>
        {view === 'items' && excelButton('btn-secondary hidden md:inline-flex shrink-0')}
      </div>

      {loading && <p className="muted py-6" role="status">Loading</p>}

      {!loading && error && <p className="status-bad" role="alert">{error}</p>}

      {ready && !hasRows && <p className="muted py-6">No sales in these dates</p>}

      {/* By item */}
      {ready && view === 'items' && hasRows && (
        <>
          {/* Phone: rows */}
          <div className="flex flex-col gap-4 md:hidden">
            {shownGroups.map(g => (
              <section key={g.type} className="flex flex-col gap-2.5">
                {!selectedType && (
                  <h3 className="section-title flex items-baseline justify-between gap-3">
                    <span>{g.type}</span>
                    <span className="tabular-nums">{qtyFmt(g.quantity)} sold, {moneyFmt(g.amount)}</span>
                  </h3>
                )}
                <div className="list-card">
                  {g.items.map(it => (
                    <div key={it.key} className="row">
                      <span className="flex-1 min-w-0 flex flex-col gap-px">
                        <span className="row-title">{it.name}</span>
                        <span className="row-sub tabular-nums">{it.challans} {it.challans === 1 ? 'challan' : 'challans'}</span>
                      </span>
                      <span className="shrink-0 max-w-[46%] flex flex-col items-end text-right">
                        <span className="row-value">{moneyFmt(it.amount)}</span>
                        <span className="row-sub font-semibold tabular-nums">{qtyFmt(it.quantity)} sold</span>
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>

          {/* Computer: table */}
          <div className="card overflow-hidden hidden md:block">
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th scope="col">Item</th>
                    <th scope="col" className="num">Qty sold</th>
                    <th scope="col" className="num">Challans</th>
                    <th scope="col" className="num">Amount</th>
                  </tr>
                </thead>
                {shownGroups.map(g => (
                  <tbody key={g.type}>
                    {!selectedType && (
                      <tr className="font-semibold">
                        <td className="!border-b">{g.type}</td>
                        <td className="num !border-b">{qtyFmt(g.quantity)}</td>
                        <td className="!border-b" />
                        <td className="num !border-b">{moneyFmt(g.amount)}</td>
                      </tr>
                    )}
                    {g.items.map(it => (
                      <tr key={it.key}>
                        <td className={`!border-b ${selectedType ? '' : 'pl-9'}`}>{it.name}</td>
                        <td className="num font-semibold !border-b">{qtyFmt(it.quantity)}</td>
                        <td className="num muted !border-b">{it.challans}</td>
                        <td className="num !border-b">{moneyFmt(it.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          </div>
        </>
      )}

      {ready && view === 'items' && limited && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="muted text-[15px] max-md:text-[13px] flex-1 min-w-[240px]">Showing the top {qtyFmt(ITEM_LIMIT)} of {qtyFmt(itemCount)} items by quantity. Subtotals and the Excel download include all of them.</p>
          <button type="button" onClick={() => setShowAllItems(true)} className="btn btn-secondary">
            Show all {qtyFmt(itemCount)}
          </button>
        </div>
      )}

      {/* Challan list */}
      {ready && view === 'challans' && hasRows && (
        <>
          {/* Phone: rows */}
          <div className="list-card md:hidden">
            {lines.map(sale => (
              <div key={sale.id} className="row">
                <span className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="row-title">{sale.challan?.customer_name}</span>
                  <span className="row-sub break-words">#{sale.challan?.challan_number}, {lineDate(sale)}, {sale.description}</span>
                </span>
                <span className="shrink-0 max-w-[46%] flex flex-col items-end text-right">
                  <span className="row-value">{moneyFmt(sale.amount)}</span>
                  <span className="row-sub font-semibold tabular-nums">{qtyFmt(sale.quantity)}{sale.rate ? ` × ${moneyFmt(sale.rate)}` : ''}</span>
                </span>
              </div>
            ))}
          </div>

          {/* Computer: table */}
          <div className="card overflow-hidden hidden md:block">
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th scope="col">Challan</th>
                    <th scope="col">Date</th>
                    <th scope="col">Customer</th>
                    <th scope="col">Item</th>
                    <th scope="col" className="num">Quantity</th>
                    <th scope="col" className="num">Rate</th>
                    <th scope="col" className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map(sale => (
                    <tr key={sale.id}>
                      <td className="font-semibold">{sale.challan?.challan_number}</td>
                      <td className="muted whitespace-nowrap">{lineDate(sale)}</td>
                      <td>{sale.challan?.customer_name}</td>
                      <td className="muted">{sale.description}</td>
                      <td className="num font-semibold">{qtyFmt(sale.quantity)}</td>
                      <td className="num muted">{sale.rate ? moneyFmt(sale.rate) : '-'}</td>
                      <td className="num font-semibold">{moneyFmt(sale.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {ready && view === 'challans' && hasRows && !showAllLines && salesData.data.length > LINE_LIMIT && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="muted text-[15px] max-md:text-[13px] flex-1 min-w-[240px]">Showing the newest {qtyFmt(LINE_LIMIT)} of {qtyFmt(salesData.data.length)} lines. The totals above include all of them.</p>
          <button type="button" onClick={() => setShowAllLines(true)} className="btn btn-secondary">
            Show all {qtyFmt(salesData.data.length)}
          </button>
        </div>
      )}

      {view === 'items' && excelButton('btn-soft w-full md:hidden')}
    </div>
  )
}
