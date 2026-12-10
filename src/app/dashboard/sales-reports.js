'use client'

import { useState, useEffect } from 'react'
import { BarChart3 } from 'lucide-react'
import {
  getProductsByCompany,
  getProductsByGrade,
  getProductSales,
  getSalesByType,
  getSalesByCompany,
  getSalesByBoardGrade,
  getGradesByType
} from '@/app/actions/reports'
import {
  istToday,
  istDaysAgo,
  istStartOfMonth,
  istStartOfPrevMonth,
  istEndOfPrevMonth,
} from '@/lib/ist'

export default function SalesReports({ productTypes, companies, boardGrades, boardCompanies }) {
  const [selectedType, setSelectedType] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('') // Company or Grade
  const [availableCategories, setAvailableCategories] = useState([]) // Dynamic categories
  const [products, setProducts] = useState([])
  const [selectedProduct, setSelectedProduct] = useState('')
  const [salesData, setSalesData] = useState(null)
  const [loading, setLoading] = useState(false)
  
  // Date range filter states
  const [dateRange, setDateRange] = useState('this_month')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')

  // Reset and load categories when type changes
  useEffect(() => {
    setSelectedCategory('')
    setProducts([])
    setSelectedProduct('')
    setSalesData(null)
    
    // MDF/Flexi are picked by grade; every other type (Plywood, Board and a
    // business's own product types) by the companies of that type
    if (['MDF', 'Flexi'].includes(selectedType)) {
      loadGradesForType()
    } else if (selectedType) {
      setAvailableCategories(companies.filter(c => c.product_type === selectedType))
    } else {
      setAvailableCategories([])
    }
    
    // Load sales for just the type if selected
    if (selectedType) {
      loadSalesForType()
    }
  }, [selectedType])

  async function loadGradesForType() {
    const result = await getGradesByType(selectedType)
    setAvailableCategories(result.data.map(g => ({ id: g, name: g })))
  }

  // Load products when category changes
  useEffect(() => {
    if (selectedCategory) {
      loadProducts()
      loadSalesForCategory()
    } else if (selectedType) {
      // Reset to type-level sales
      loadSalesForType()
    } else {
      setProducts([])
      setSelectedProduct('')
      setSalesData(null)
    }
  }, [selectedCategory])

  // Reload data when date range changes
  useEffect(() => {
    if (selectedProduct) {
      loadSalesForProduct()
    } else if (selectedCategory) {
      loadSalesForCategory()
    } else if (selectedType) {
      loadSalesForType()
    }
  }, [dateRange, customStart, customEnd])

  // Load sales when product changes
  useEffect(() => {
    if (selectedProduct) {
      loadSalesForProduct()
    } else if (selectedCategory) {
      // Reset to category-level sales
      loadSalesForCategory()
    } else if (selectedType) {
      // Reset to type-level sales
      loadSalesForType()
    }
  }, [selectedProduct])

  async function loadSalesForType() {
    setLoading(true)
    const result = await getSalesByType(selectedType)
    setSalesData(result)
    setLoading(false)
  }

  async function loadSalesForCategory() {
    setLoading(true)
    let result
    
    if (!['MDF', 'Flexi'].includes(selectedType)) {
      result = await getSalesByCompany(selectedCategory)
    } else if (['MDF', 'Flexi'].includes(selectedType)) {
      result = await getSalesByBoardGrade(selectedCategory)
    }
    
    setSalesData(result)
    setLoading(false)
  }

  async function loadSalesForProduct() {
    setLoading(true)
    const result = await getProductSales(selectedProduct)
    setSalesData(result)
    setLoading(false)
  }

  async function loadProducts() {
    setLoading(true)
    let result
    
    if (!['MDF', 'Flexi'].includes(selectedType)) {
      result = await getProductsByCompany(selectedCategory)
    } else if (['MDF', 'Flexi'].includes(selectedType)) {
      result = await getProductsByGrade(selectedCategory)
    }
    
    setProducts(result?.data || [])
    setSelectedProduct('')
    setLoading(false)
  }

  // Compute the date range for the current filter. All boundaries in IST.
  function getDateRange() {
    let startDate = null
    let endDate = null

    switch (dateRange) {
      case 'last_7_days':
        startDate = istDaysAgo(7)
        endDate = istToday()
        break

      case 'this_month':
        startDate = istStartOfMonth()
        endDate = istToday()
        break

      case 'last_month':
        startDate = istStartOfPrevMonth()
        endDate = istEndOfPrevMonth()
        break

      case 'custom':
        startDate = customStart || null
        endDate = customEnd || null
        break
    }

    return { startDate, endDate }
  }

  async function loadSalesForType() {
    setLoading(true)
    const { startDate, endDate } = getDateRange()
    const result = await getSalesByType(selectedType, startDate, endDate)
    setSalesData(result)
    setLoading(false)
  }

  async function loadSalesForCategory() {
    setLoading(true)
    const { startDate, endDate } = getDateRange()
    let result
    
    if (!['MDF', 'Flexi'].includes(selectedType)) {
      result = await getSalesByCompany(selectedCategory, startDate, endDate)
    } else if (['MDF', 'Flexi'].includes(selectedType)) {
      result = await getSalesByBoardGrade(selectedCategory, startDate, endDate)
    }
    
    setSalesData(result)
    setLoading(false)
  }

  async function loadSalesForProduct() {
    setLoading(true)
    const { startDate, endDate } = getDateRange()
    const result = await getProductSales(selectedProduct, startDate, endDate)
    setSalesData(result)
    setLoading(false)
  }

  function getProductLabel(product) {
    // Whatever the item has: grade (MDF/Flexi and custom types), size, thickness
    const clean = v => (v && v !== 'null' ? v : '')
    const size = [clean(product.measurement), clean(product.thickness)].filter(Boolean).join(' × ')
    return [clean(product.grade), size].filter(Boolean).join(' · ') || 'Item'
  }

  // Determine what to show in second dropdown
  const isGradeBased = ['MDF', 'Flexi'].includes(selectedType)
  const isCompanyBased = !!selectedType && !isGradeBased
  const secondDropdownLabel = isCompanyBased
    ? 'Select Company'
    : isGradeBased
      ? `Select ${selectedType} Type`
      : 'Select Category'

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
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        {/* Product Type Dropdown */}
        <div>
          <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
            1. Product Type
          </label>
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="w-full px-4 py-2.5 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent"
          >
            <option value="">-- Choose Type --</option>
            {productTypes.map(type => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>
        </div>

        {/* Category Dropdown (Company or Grade) */}
        <div>
          <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
            2. {secondDropdownLabel}
          </label>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            disabled={!selectedType || availableCategories.length === 0}
            className="w-full px-4 py-2.5 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent disabled:bg-neutral-100 dark:disabled:bg-neutral-900 disabled:text-neutral-400 dark:disabled:text-neutral-600 disabled:cursor-not-allowed"
          >
            <option value="">-- Choose {isCompanyBased ? 'Company' : 'Type'} --</option>
            {availableCategories.map(option => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        </div>

        {/* Specific Product Dropdown */}
        <div>
          <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
            3. Specific Product
          </label>
          <select
            value={selectedProduct}
            onChange={(e) => setSelectedProduct(e.target.value)}
            disabled={!selectedCategory || products.length === 0}
            className="w-full px-4 py-2.5 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent disabled:bg-neutral-100 dark:disabled:bg-neutral-900 disabled:text-neutral-400 dark:disabled:text-neutral-600 disabled:cursor-not-allowed"
          >
            <option value="">-- Choose Product --</option>
            {products.map(product => (
              <option key={product.id} value={product.id}>
                {getProductLabel(product)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="text-center py-12 bg-neutral-50 dark:bg-neutral-900 rounded-xl">
          <div className="inline-block w-8 h-8 border-4 border-brand border-t-transparent rounded-full animate-spin mb-3"></div>
          <p className="font-medium text-neutral-600 dark:text-neutral-400">Loading...</p>
        </div>
      )}

      {/* Sales Results */}
      {!loading && salesData && (
        <div className="border border-neutral-200 dark:border-white/10 rounded-xl overflow-hidden">
          {/* Total Summary */}
          <div className="bg-brand text-brand-contrast p-6">
            <h3 className="text-lg font-bold mb-4">Total Sales</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <p className="text-sm text-brand-contrast/70 mb-1">Total Quantity Sold</p>
                <p className="text-4xl font-bold">{salesData.totalQuantity}</p>
              </div>
              <div>
                <p className="text-sm text-brand-contrast/70 mb-1">Total Revenue</p>
                <p className="text-4xl font-bold">₹{salesData.totalRevenue.toLocaleString('en-IN')}</p>
              </div>
            </div>
          </div>

          {/* Sales Details Table */}
          {salesData.data && salesData.data.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-white/10">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-700 dark:text-neutral-300 uppercase">Challan #</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-700 dark:text-neutral-300 uppercase">Date</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-700 dark:text-neutral-300 uppercase">Customer</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-neutral-700 dark:text-neutral-300 uppercase">Quantity</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-neutral-700 dark:text-neutral-300 uppercase">Rate</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-neutral-700 dark:text-neutral-300 uppercase">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {salesData.data.map((sale) => (
                    <tr key={sale.id} className="hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
                      <td className="px-4 py-3 font-medium text-neutral-900 dark:text-neutral-100">
                        {sale.challan?.challan_number}
                      </td>
                      <td className="px-4 py-3 text-neutral-600 dark:text-neutral-400">
                        {sale.challan?.date ? new Date(sale.challan.date).toLocaleDateString('en-IN') : '-'}
                      </td>
                      <td className="px-4 py-3 text-neutral-900 dark:text-neutral-100">
                        {sale.challan?.customer_name}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-neutral-900 dark:text-neutral-100">
                        {sale.quantity}
                      </td>
                      <td className="px-4 py-3 text-right text-neutral-600 dark:text-neutral-400">
                        {sale.rate ? `₹${sale.rate.toFixed(2)}` : '-'}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-neutral-900 dark:text-neutral-100">
                        ₹{sale.amount.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* No Sales Message */}
          {salesData.data && salesData.data.length === 0 && (
            <div className="p-12 text-center">
              <p className="text-lg font-medium text-neutral-600 dark:text-neutral-400">No sales found for this product</p>
            </div>
          )}
        </div>
      )}

      {/* Empty State */}
      {!loading && !salesData && (
        <div className="border-2 border-dashed border-neutral-300 dark:border-neutral-700 rounded-xl p-12 text-center">
          <BarChart3 className="w-16 h-16 mx-auto mb-4 text-neutral-400 dark:text-neutral-500" />
          <p className="text-neutral-600 dark:text-neutral-400 font-medium">Select a product to view sales data</p>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-2">Choose product type, then category, then specific product</p>
        </div>
      )}
    </div>
  )
}
