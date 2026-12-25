'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'

export default function CreditorPaymentFilters({ creditorId }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const currentFilter = searchParams.get('filter') || 'all'
  const currentYear = searchParams.get('year')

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

    router.push(`/dashboard/creditors/${creditorId}/payments?${params.toString()}`)
  }

  const handleYearChange = (year) => {
    setSelectedYear(year)
    const params = new URLSearchParams(searchParams)
    params.set('filter', 'year')
    params.set('year', year)
    params.delete('startDate')
    params.delete('endDate')
    router.push(`/dashboard/creditors/${creditorId}/payments?${params.toString()}`)
  }

  const handleCustomDateApply = () => {
    const params = new URLSearchParams(searchParams)
    params.set('filter', 'custom')
    if (startDate) params.set('startDate', startDate)
    if (endDate) params.set('endDate', endDate)
    params.delete('year')
    router.push(`/dashboard/creditors/${creditorId}/payments?${params.toString()}`)
  }

  const currentYearNum = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => currentYearNum - i)

  return (
    <div className="flex flex-col gap-3">
      <div className="chips" role="group" aria-label="Period">
        {filters.map((filter) => (
          <button
            key={filter.value}
            type="button"
            onClick={() => handleFilterChange(filter.value)}
            aria-pressed={currentFilter === filter.value}
            className="chip"
          >
            {filter.label}
          </button>
        ))}
      </div>

      {currentFilter === 'year' && (
        <select
          value={selectedYear}
          onChange={(e) => handleYearChange(e.target.value)}
          aria-label="Year"
          className="field md:w-40"
        >
          {years.map((year) => (
            <option key={year} value={year}>{year}</option>
          ))}
        </select>
      )}

      {currentFilter === 'custom' && (
        <div className="flex flex-col md:flex-row md:items-end gap-3">
          <div className="flex-1 md:flex-none md:w-48">
            <label htmlFor="creditor-from" className="field-label">From</label>
            <input id="creditor-from" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="field" />
          </div>
          <div className="flex-1 md:flex-none md:w-48">
            <label htmlFor="creditor-to" className="field-label">To</label>
            <input id="creditor-to" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="field" />
          </div>
          <button type="button" onClick={handleCustomDateApply} className="btn btn-secondary md:h-[54px]">
            Apply
          </button>
        </div>
      )}
    </div>
  )
}
