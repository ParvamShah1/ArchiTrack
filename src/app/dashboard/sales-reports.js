'use client'

import { useState, useEffect, useRef } from 'react'
import { BarChart3, Download } from 'lucide-react'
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
const selectCls = 'w-full px-4 py-2.5 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent disabled:bg-neutral-100 dark:disabled:bg-neutral-900 disabled:text-neutral-400 dark:disabled:text-neutral-600 disabled:cursor-not-allowed'
const th = 'px-4 py-3 text-xs font-semibold text-neutral-700 dark:text-neutral-300 uppercase'
const qtyFmt = (n) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })
const moneyFmt = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// Sales Reports on the dashboard (owner/manager). Filters: product type,
// company (or grade for MDF/Flexi) and one product, each with "All". Two
// views of the same sales: "By item" (quantity sold per item, highest first,
// with an Excel download) and "Challan list" (every challan line).
export default function SalesReports({ productTypes, companies }) {
  const [view, setView] = useState('items') // 'items' | 'challans'
  const [selectedType, setSelectedType] = useState('') // '' = all
  const [selectedCategory, setSelectedCategory] = useState('') // company id or grade; '' = all
  const [availableCategories, setAvailableCategories] = useState([])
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
    if (!type) setAvailableCategories([])
    else if (GRADE_TYPES.includes(type)) {
      setAvailableCategories([])
      getGradesByType(type).then(r => setAvailableCategories((r.data || []).map(g => ({ id: g, name: g }))))
    } else setAvailableCategories(companies.filter(c => c.product_type === type))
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

  return (
    <div className="bg-white dark:bg-[#1a1a1d] border border-neutral-200 dark:border-white/5 rounded-2xl p-5 sm:p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 pb-4 border-b border-neutral-200 dark:border-white/5 flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <div className="bg-brand text-brand-contrast p-2 rounded-lg">
            <BarChart3 className="w-5 h-5" />
          </div>
          <h2 className="text-2xl font-bold text-brand">Sales Reports</h2>
        </div>

        {/* Date Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-neutral-100/50 dark:bg-white/5 p-1 rounded-lg border border-neutral-200 dark:border-white/10 max-w-full overflow-x-auto">
            {[
              { key: 'last_7_days', label: 'Last 7 Days' },
              { key: 'this_month', label: 'This Month' },
              { key: 'last_month', label: 'Last Month' },
              { key: 'custom', label: 'Custom' },
            ].map(opt => (
              <button
                key={opt.key}
                onClick={() => setDateRange(opt.key)}
                className={`flex-shrink-0 whitespace-nowrap px-3 py-2 sm:py-1.5 text-sm font-medium rounded-md transition-all ${
                  dateRange === opt.key
                    ? 'bg-brand text-brand-contrast font-semibold'
                    : 'text-neutral-600 dark:text-neutral-300 hover:text-brand hover:bg-brand/5 dark:hover:bg-white/10'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {dateRange === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto animate-in fade-in slide-in-from-right-4">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="flex-1 min-w-[130px] sm:flex-none px-3 py-1.5 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 border border-neutral-300 dark:border-neutral-700 rounded-lg text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand"
              />
              <span className="text-neutral-400 dark:text-neutral-500">-</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="flex-1 min-w-[130px] sm:flex-none px-3 py-1.5 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 border border-neutral-300 dark:border-neutral-700 rounded-lg text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand"
              />
            </div>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
        <div>
          <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">Product type</label>
          <select value={selectedType} onChange={(e) => chooseType(e.target.value)} className={selectCls}>
            <option value="">All products</option>
            {productTypes.map(type => <option key={type} value={type}>{type}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">{isGradeBased ? `${selectedType} type` : 'Company'}</label>
          <select value={selectedCategory} onChange={(e) => chooseCategory(e.target.value)} disabled={!selectedType || availableCategories.length === 0} className={selectCls}>
            <option value="">{isGradeBased ? 'All types' : 'All companies'}</option>
            {availableCategories.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">Product</label>
          <select value={selectedProduct} onChange={(e) => setSelectedProduct(e.target.value)} disabled={!selectedCategory || products.length === 0} className={selectCls}>
            <option value="">All items</option>
            {products.map(product => <option key={product.id} value={product.id}>{getProductLabel(product)}</option>)}
          </select>
        </div>
      </div>

      {/* View switch */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="inline-flex p-1 rounded-xl bg-neutral-100 dark:bg-white/5 border border-neutral-200 dark:border-white/10">
          {[
            { key: 'items', label: 'By item (qty)' },
            { key: 'challans', label: 'Challan list' },
          ].map(opt => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setView(opt.key)}
              className={`px-4 min-h-[40px] text-sm font-medium rounded-lg transition-colors ${
                view === opt.key ? 'bg-brand text-brand-contrast font-semibold' : 'text-neutral-600 dark:text-neutral-300 hover:text-brand'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        {view === 'items' && (
          <button
            type="button"
            onClick={downloadExcel}
            disabled={loading || !hasRows}
            className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-white/5 disabled:opacity-50"
          >
            <Download size={18} /> Download Excel
          </button>
        )}
      </div>

      {loading && (
        <div className="text-center py-12 bg-neutral-50 dark:bg-neutral-900 rounded-xl">
          <div className="inline-block w-8 h-8 border-4 border-brand border-t-transparent rounded-full animate-spin mb-3"></div>
          <p className="font-medium text-neutral-600 dark:text-neutral-400">Loading...</p>
        </div>
      )}

      {!loading && error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-sm">{error}</div>
      )}

      {!loading && !error && current && (
        <div className="border border-neutral-200 dark:border-white/10 rounded-xl overflow-hidden">
          {/* Totals */}
          <div className="bg-brand text-brand-contrast p-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <p className="text-sm text-brand-contrast/70 mb-1">Total quantity sold</p>
                <p className="text-2xl sm:text-3xl xl:text-4xl font-bold whitespace-nowrap tabular-nums">{qtyFmt(totalQuantity)}</p>
              </div>
              {view === 'items' && (
                <div>
                  <p className="text-sm text-brand-contrast/70 mb-1">Items sold</p>
                  <p className="text-2xl sm:text-3xl xl:text-4xl font-bold whitespace-nowrap tabular-nums">{qtyFmt(itemData?.items?.length || 0)}</p>
                </div>
              )}
              <div>
                <p className="text-sm text-brand-contrast/70 mb-1">Total amount</p>
                <p className="text-2xl sm:text-3xl xl:text-4xl font-bold whitespace-nowrap tabular-nums">{moneyFmt(totalRevenue)}</p>
              </div>
            </div>
          </div>

          {/* By item */}
          {view === 'items' && hasRows && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px]">
                <thead>
                  <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-white/10">
                    <th className={`${th} text-left`}>Item</th>
                    <th className={`${th} text-right`}>Qty sold</th>
                    <th className={`${th} text-right`}>Challans</th>
                    <th className={`${th} text-right`}>Amount</th>
                  </tr>
                </thead>
                {shownGroups.map(g => (
                  <tbody key={g.type} className="divide-y divide-neutral-200 dark:divide-neutral-800 border-b border-neutral-200 dark:border-neutral-800">
                    {!selectedType && (
                      <tr className="bg-neutral-50/70 dark:bg-white/[0.03]">
                        <td className="px-4 py-2.5 text-sm font-semibold text-neutral-900 dark:text-white">{g.type}</td>
                        <td className="px-4 py-2.5 text-right text-sm font-semibold text-neutral-900 dark:text-white">{qtyFmt(g.quantity)}</td>
                        <td />
                        <td className="px-4 py-2.5 text-right text-sm font-semibold text-neutral-900 dark:text-white">{moneyFmt(g.amount)}</td>
                      </tr>
                    )}
                    {g.items.map(it => (
                      <tr key={it.key} className="hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
                        <td className={`px-4 py-3 text-neutral-900 dark:text-neutral-100 ${selectedType ? '' : 'pl-8'}`}>{it.name}</td>
                        <td className="px-4 py-3 text-right font-bold text-neutral-900 dark:text-neutral-100">{qtyFmt(it.quantity)}</td>
                        <td className="px-4 py-3 text-right text-neutral-600 dark:text-neutral-400">{it.challans}</td>
                        <td className="px-4 py-3 text-right text-neutral-600 dark:text-neutral-400">{moneyFmt(it.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          )}

          {view === 'items' && limited && (
            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-neutral-500 dark:text-neutral-400 border-t border-neutral-200 dark:border-neutral-800">
              <span>Showing the top {qtyFmt(ITEM_LIMIT)} of {qtyFmt(itemCount)} items by quantity. Subtotals and the Excel download include all of them.</span>
              <button type="button" onClick={() => setShowAllItems(true)} className="px-4 min-h-[44px] rounded-xl font-medium text-neutral-900 dark:text-white border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-white/5">
                Show all {qtyFmt(itemCount)}
              </button>
            </div>
          )}

          {/* Challan list */}
          {view === 'challans' && hasRows && (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-white/10">
                    <th className={`${th} text-left`}>Challan #</th>
                    <th className={`${th} text-left`}>Date</th>
                    <th className={`${th} text-left`}>Customer</th>
                    <th className={`${th} text-left`}>Item</th>
                    <th className={`${th} text-right`}>Quantity</th>
                    <th className={`${th} text-right`}>Rate</th>
                    <th className={`${th} text-right`}>Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {(showAllLines ? salesData.data : salesData.data.slice(0, LINE_LIMIT)).map((sale) => (
                    <tr key={sale.id} className="hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
                      <td className="px-4 py-3 font-medium text-neutral-900 dark:text-neutral-100">{sale.challan?.challan_number}</td>
                      <td className="px-4 py-3 text-neutral-600 dark:text-neutral-400">
                        {sale.challan?.date ? new Date(sale.challan.date).toLocaleDateString('en-IN') : '-'}
                      </td>
                      <td className="px-4 py-3 text-neutral-900 dark:text-neutral-100">{sale.challan?.customer_name}</td>
                      <td className="px-4 py-3 text-neutral-600 dark:text-neutral-400">{sale.description}</td>
                      <td className="px-4 py-3 text-right font-semibold text-neutral-900 dark:text-neutral-100">{qtyFmt(sale.quantity)}</td>
                      <td className="px-4 py-3 text-right text-neutral-600 dark:text-neutral-400">{sale.rate ? moneyFmt(sale.rate) : '-'}</td>
                      <td className="px-4 py-3 text-right font-bold text-neutral-900 dark:text-neutral-100">{moneyFmt(sale.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {view === 'challans' && hasRows && !showAllLines && salesData.data.length > LINE_LIMIT && (
            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-neutral-500 dark:text-neutral-400 border-t border-neutral-200 dark:border-neutral-800">
              <span>Showing the newest {qtyFmt(LINE_LIMIT)} of {qtyFmt(salesData.data.length)} lines. The totals above include all of them.</span>
              <button type="button" onClick={() => setShowAllLines(true)} className="px-4 min-h-[44px] rounded-xl font-medium text-neutral-900 dark:text-white border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-white/5">
                Show all {qtyFmt(salesData.data.length)}
              </button>
            </div>
          )}

          {!hasRows && (
            <div className="p-12 text-center">
              <p className="text-lg font-medium text-neutral-600 dark:text-neutral-400">No sales in these dates</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
