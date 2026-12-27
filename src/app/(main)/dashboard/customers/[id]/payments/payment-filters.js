'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import PeriodSelect from '../../period-select'

/**
 * Period and site of the ledger, kept in the URL. `startTransition` lets a
 * caller know when the new figures are still loading; `inline` puts them in one
 * row on a computer.
 */
export default function PaymentFilters({ customerId, sites = [], idPrefix = 'ledger', inline = false, startTransition = (fn) => fn() }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const currentFilter = searchParams.get('filter') || 'all'
  const currentYear = searchParams.get('year')
  const currentSite = searchParams.get('site') || ''
  
  const [selectedYear, setSelectedYear] = useState(currentYear || new Date().getFullYear().toString())
  const [startDate, setStartDate] = useState(searchParams.get('startDate') || '')
  const [endDate, setEndDate] = useState(searchParams.get('endDate') || '')

  const filters = [
    { value: 'all', label: 'All time' },
    { value: 'last7days', label: 'Last 7 days' },
    { value: 'thisMonth', label: 'This month' },
    { value: 'lastMonth', label: 'Last month' },
    { value: 'year', label: 'Year' },
    { value: 'custom', label: 'Custom' },
  ]

  const go = (params) => {
    startTransition(() => router.push(`/dashboard/customers/${customerId}/payments?${params.toString()}`, { scroll: false }))
  }

  const handleFilterChange = (filterValue) => {
    const params = new URLSearchParams(searchParams)
    
    if (filterValue === 'all') {
      params.delete('filter')
      params.delete('year')
      params.delete('startDate')
      params.delete('endDate')
    } else if (filterValue === 'year') {
      params.set('filter', filterValue)
      params.set('year', selectedYear)
      params.delete('startDate')
      params.delete('endDate')
    } else if (filterValue === 'custom') {
      params.set('filter', filterValue)
      params.delete('year')
      if (startDate) params.set('startDate', startDate)
      if (endDate) params.set('endDate', endDate)
    } else {
      params.set('filter', filterValue)
      params.delete('year')
      params.delete('startDate')
      params.delete('endDate')
    }
    
    go(params)
  }

  const handleYearChange = (year) => {
    setSelectedYear(year)
    const params = new URLSearchParams(searchParams)
    params.set('filter', 'year')
    params.set('year', year)
    params.delete('startDate')
    params.delete('endDate')
    go(params)
  }

  const handleSiteChange = (siteId) => {
    const params = new URLSearchParams(searchParams)
    if (siteId) {
      params.set('site', siteId)
    } else {
      params.delete('site')
    }
    go(params)
  }

  const handleCustomDateApply = () => {
    const params = new URLSearchParams(searchParams)
    params.set('filter', 'custom')
    if (startDate) params.set('startDate', startDate)
    if (endDate) params.set('endDate', endDate)
    params.delete('year')
    go(params)
  }

  // Generate year options (last 5 years)
  const currentYearNum = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => currentYearNum - i)

  return (
    <div className={`flex flex-col gap-4 ${inline ? 'md:flex-row md:flex-wrap md:items-start md:gap-x-6' : ''}`}>
      <PeriodSelect id={`${idPrefix}-period`} value={currentFilter} onChange={handleFilterChange} options={filters} className={inline ? 'md:w-[220px]' : ''} />

      {currentFilter === 'year' && (
        <div className="md:max-w-[200px]">
          <label htmlFor={`${idPrefix}-year`} className="field-label">Year</label>
          <select
            id={`${idPrefix}-year`}
            value={selectedYear}
            onChange={(e) => handleYearChange(e.target.value)}
            className="field"
          >
            {years.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </div>
      )}

      {currentFilter === 'custom' && (
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[150px] md:flex-none">
            <label htmlFor={`${idPrefix}-from`} className="field-label">From</label>
            <input
              id={`${idPrefix}-from`}
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="field"
            />
          </div>
          <div className="flex-1 min-w-[150px] md:flex-none">
            <label htmlFor={`${idPrefix}-to`} className="field-label">To</label>
            <input
              id={`${idPrefix}-to`}
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="field"
            />
          </div>
          <button type="button" onClick={handleCustomDateApply} className="btn btn-secondary h-[54px] max-md:h-[46px]">
            Show
          </button>
        </div>
      )}

      {sites.length > 0 && (
        <div className="min-w-0 flex flex-col gap-2.5 md:gap-1.5">
          <p className="section-title">Site</p>
          <div className="chips" role="group" aria-label="Site">
            <button type="button" onClick={() => handleSiteChange('')} aria-pressed={!currentSite} className="chip">
              All sites
            </button>
            {sites.map((site) => (
              <button
                key={site.id}
                type="button"
                onClick={() => handleSiteChange(site.id)}
                aria-pressed={currentSite === site.id}
                className="chip h-auto max-md:h-auto min-h-[44px] max-md:min-h-[36px] max-w-full py-2 leading-tight whitespace-normal text-left"
              >
                {[site.flat_number, site.address].filter(Boolean).join(', ')}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
