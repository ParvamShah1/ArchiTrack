'use client'

import { useCan } from '@/components/permissions-context'
import { getSitesByCustomer } from '@/app/actions/sites'
import { formatDate } from '@/lib/utils'
import { shortDate } from '../challans/challan-figures'
import PeriodSelect from '../customers/period-select'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { useState, useEffect } from 'react'

const DATE_FILTERS = [
  { value: 'all', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'Last 30 days' },
  { value: 'year', label: 'By year' },
  { value: 'monthYear', label: 'By month' },
  { value: 'custom', label: 'Custom' },
]

export default function SitesList({ customerId, customer }) {
  const can = useCan()
  const [sites, setSites] = useState([])
  const [loading, setLoading] = useState(true)
  const [sortOrder, setSortOrder] = useState('desc')
  const [dateFilter, setDateFilter] = useState('all')
  const [customStartDate, setCustomStartDate] = useState('')
  const [customEndDate, setCustomEndDate] = useState('')
  const [selectedYear, setSelectedYear] = useState('')
  const [selectedMonth, setSelectedMonth] = useState('')

  useEffect(() => {
    async function loadSites() {
      setLoading(true)
      const data = await getSitesByCustomer(customerId, sortOrder)
      setSites(data)
      setLoading(false)
    }

    if (customerId) {
      loadSites()
    }
  }, [customerId, sortOrder])

  function toggleSort() {
    setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')
  }

  function handleFilterChange(value) {
    setDateFilter(value)
    // Reset custom filters when changing filter type
    if (value !== 'custom') {
      setCustomStartDate('')
      setCustomEndDate('')
    }
    if (value !== 'year') {
      setSelectedYear('')
    }
    if (value !== 'month') {
      setSelectedMonth('')
    }
  }

  function clearFilters() {
    setDateFilter('all')
    setCustomStartDate('')
    setCustomEndDate('')
    setSelectedYear('')
    setSelectedMonth('')
  }

  // Get available years from sites
  const availableYears = [...new Set(sites.map(site => 
    new Date(site.created_at).getFullYear()
  ))].sort((a, b) => b - a)

  // Filter sites by date
  const filteredSites = sites.filter(site => {
    if (dateFilter === 'all') return true
    
    const siteDate = new Date(site.created_at)
    const now = new Date()
    
    if (dateFilter === 'today') {
      return siteDate.toDateString() === now.toDateString()
    } else if (dateFilter === 'week') {
      const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
      return siteDate >= weekAgo
    } else if (dateFilter === 'month') {
      const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
      return siteDate >= monthAgo
    } else if (dateFilter === 'custom' && customStartDate && customEndDate) {
      const start = new Date(customStartDate)
      const end = new Date(customEndDate)
      end.setHours(23, 59, 59, 999) // Include entire end date
      return siteDate >= start && siteDate <= end
    } else if (dateFilter === 'year' && selectedYear) {
      return siteDate.getFullYear() === parseInt(selectedYear)
    } else if (dateFilter === 'monthYear' && selectedMonth) {
      const [year, month] = selectedMonth.split('-')
      return siteDate.getFullYear() === parseInt(year) && 
             siteDate.getMonth() === parseInt(month) - 1
    }
    
    return true
  })

  const heading = (
    <div>
      <h2 className="section-title break-words md:text-2xl md:font-semibold md:leading-tight md:text-neutral-950 dark:md:text-neutral-50">{customer.name}</h2>
      <p className="page-sub break-words tabular-nums">
        {[customer.phone, customer.email, !loading && `${filteredSites.length} ${filteredSites.length === 1 ? 'site' : 'sites'}`].filter(Boolean).join(', ')}
      </p>
    </div>
  )

  if (loading) {
    return <div>{heading}<p className="muted py-6">Loading sites...</p></div>
  }

  if (sites.length === 0) {
    return (
      <div>
        {heading}
        <p className="muted mt-6 mb-4">No sites for this customer yet.</p>
        {can('sites.create') && (
          <Link href={`/dashboard/sites/new?customer=${customerId}`} className="btn btn-primary">
            <Plus size={20} />
            Site
          </Link>
        )}
      </div>
    )
  }

  const laminateCount = (site) => site.laminate_entries?.[0]?.count || 0

  return (
    <div className="flex flex-col gap-4 min-w-0">
      <div className="hidden md:block">{heading}</div>

      {/* Filters */}
      <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-start md:gap-x-6">
        <PeriodSelect
          id="sites-period"
          value={dateFilter}
          options={DATE_FILTERS}
          onChange={(v) => (v === 'all' ? clearFilters() : handleFilterChange(v))}
          className="md:w-[220px]"
        />

        {/* Year */}
        {dateFilter === 'year' && (
          <div className="max-w-xs">
            <label htmlFor="site-year" className="field-label">Year</label>
            <select
              id="site-year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="field"
            >
              <option value="">Choose year</option>
              {availableYears.map(year => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </div>
        )}

        {/* Month */}
        {dateFilter === 'monthYear' && (
          <div className="max-w-xs">
            <label htmlFor="site-month" className="field-label">Month</label>
            <input
              id="site-month"
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="field"
            />
          </div>
        )}

        {/* Custom range */}
        {dateFilter === 'custom' && (
          <div className="grid grid-cols-2 gap-3 max-w-md">
            <div>
              <label htmlFor="site-from" className="field-label">From</label>
              <input
                id="site-from"
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="field"
              />
            </div>
            <div>
              <label htmlFor="site-to" className="field-label">To</label>
              <input
                id="site-to"
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="field"
              />
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2.5 md:gap-1.5">
          <p className="section-title">Sort</p>
          <div className="chips" role="group" aria-label="Sort">
            <button type="button" className="chip" aria-pressed={sortOrder === 'desc'} onClick={() => sortOrder !== 'desc' && toggleSort()}>
              Newest first
            </button>
            <button type="button" className="chip" aria-pressed={sortOrder === 'asc'} onClick={() => sortOrder !== 'asc' && toggleSort()}>
              Oldest first
            </button>
          </div>
        </div>
      </div>

      <div className="md:hidden -mb-1.5">{heading}</div>

      {filteredSites.length === 0 ? (
        <p className="muted py-6">No sites in these dates.</p>
      ) : (
        <>
          {/* Phone: rows */}
          <div className="list-card md:hidden">
            {filteredSites.map((site) => (
              <Link
                key={site.id}
                href={`/dashboard/sites/${site.id}`}
                className="row -mx-1 px-1 rounded-lg hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
              >
                <span className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="row-title">{site.flat_number}</span>
                  <span className="row-sub break-words">
                    {[site.address, shortDate(site.created_at), site.salesperson].filter(Boolean).join(', ')}
                  </span>
                </span>
                <span className="shrink-0 flex flex-col items-end text-right tabular-nums">
                  <span className="row-value">{laminateCount(site)}</span>
                  <span className="row-sub font-semibold">{laminateCount(site) === 1 ? 'laminate' : 'laminates'}</span>
                </span>
              </Link>
            ))}
          </div>

          {/* Computer: table */}
          <div className="hidden md:block card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Site</th>
                    <th>Address</th>
                    <th>Salesperson</th>
                    <th>Added</th>
                    <th className="num">Laminates</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSites.map((site) => (
                    <tr key={site.id}>
                      <td>
                        <Link href={`/dashboard/sites/${site.id}`} className="font-semibold hover:underline underline-offset-[3px]">
                          {site.flat_number}
                        </Link>
                      </td>
                      <td className="muted max-w-md">{site.address}</td>
                      <td className="muted">{site.salesperson || ''}</td>
                      <td className="muted whitespace-nowrap">{formatDate(site.created_at)}</td>
                      <td className="num font-semibold">{laminateCount(site)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
