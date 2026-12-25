'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Eye, Edit, Trash2, Search, ChevronRight } from 'lucide-react'
import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { deleteQuotation } from '@/app/actions/quotations'
import Pagination from '@/app/components/pagination'

function money(n) {
  return '₹' + (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

function shortDate(d) {
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

function StatusWord({ q }) {
  return q.converted_to_challan_id
    ? <span className="status-ok">Converted</span>
    : <span className="muted font-semibold">Draft</span>
}

/**
 * Search box in the kit's look. Works like the shared SearchInput: writes the
 * text to ?q= (debounced) and goes back to page 1 when it changes.
 */
function QuotationSearch() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [value, setValue] = useState(searchParams.get('q') || '')
  const lastUrlValueRef = useRef(searchParams.get('q') || '')

  // Follow the URL when it changes from outside (back / forward)
  useEffect(() => {
    const urlValue = searchParams.get('q') || ''
    if (urlValue !== lastUrlValueRef.current) {
      lastUrlValueRef.current = urlValue
      setValue(urlValue)
    }
  }, [searchParams])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (value === lastUrlValueRef.current) return
      lastUrlValueRef.current = value
      const params = new URLSearchParams(searchParams.toString())
      params.delete('page')
      if (value) params.set('q', value)
      else params.delete('q')
      const qs = params.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    }, 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  return (
    <label className="search">
      <Search size={20} />
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Number, customer or phone"
        aria-label="Search quotations"
      />
    </label>
  )
}

export default function QuotationList({ quotations, canEdit = false, canDelete = false, currentPage, totalCount, pageSize, hasSearch }) {
  const router = useRouter()
  // Filters the quotations loaded on this page (status and walk-in come with each row)
  const [filter, setFilter] = useState('all')

  async function handleDelete(id, quotationNumber) {
    if (!confirm(`Delete quotation #${quotationNumber}? This cannot be undone.`)) return
    const result = await deleteQuotation(id)
    if (result.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  const hasWalkin = quotations.some(q => q.is_walkin)
  const chips = [
    { key: 'all', label: 'All' },
    { key: 'draft', label: 'Draft' },
    { key: 'converted', label: 'Converted' },
    ...(hasWalkin ? [{ key: 'walkin', label: 'Walk-in' }] : []),
  ]
  const activeFilter = chips.some(c => c.key === filter) ? filter : 'all'
  const shown = quotations.filter(q => {
    if (activeFilter === 'draft') return !q.converted_to_challan_id
    if (activeFilter === 'converted') return !!q.converted_to_challan_id
    if (activeFilter === 'walkin') return !!q.is_walkin
    return true
  })
  const morePages = totalCount > quotations.length
  const emptyText = activeFilter !== 'all'
    ? (morePages ? 'None on this page.' : 'None.')
    : (hasSearch ? 'No quotations match your search.' : 'No quotations yet.')

  return (
    <div className="flex flex-col gap-4">
      <QuotationSearch />
      <div className="chips">
        {chips.map(c => (
          <button key={c.key} type="button" className="chip" aria-pressed={activeFilter === c.key} onClick={() => setFilter(c.key)}>
            {c.label}
          </button>
        ))}
      </div>
      {activeFilter !== 'all' && morePages && (
        <p className="text-[15px] muted -mt-1">Showing matches from this page only.</p>
      )}

      {shown.length === 0 ? (
        <p className="muted py-6">{emptyText}</p>
      ) : (
        <>
          {/* Phone: rows. The row opens the quotation, where Edit and Delete are. */}
          <div className="list-card md:hidden">
            {shown.map(q => (
              <Link key={q.id} href={`/dashboard/quotations/${q.id}`} className="row">
                <span className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="row-title">{q.customer_name}</span>
                  <span className="row-sub">
                    #{q.quotation_number}, {shortDate(q.date)}{q.is_walkin ? ', walk-in' : ''}
                  </span>
                </span>
                <span className="shrink-0 flex flex-col items-end text-right">
                  <span className="row-value">{money(q.total_amount)}</span>
                  <span className="text-[15px]"><StatusWord q={q} /></span>
                </span>
                <ChevronRight size={20} className="shrink-0 muted" />
              </Link>
            ))}
          </div>

          {/* Computer: table */}
          <div className="card overflow-hidden hidden md:block">
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>No.</th>
                    <th>Customer</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th className="num">Total</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {shown.map(q => (
                    <tr key={q.id}>
                      <td className="font-semibold whitespace-nowrap">
                        <Link href={`/dashboard/quotations/${q.id}`} className="hover:underline">{q.quotation_number}</Link>
                      </td>
                      <td>
                        <Link href={`/dashboard/quotations/${q.id}`} className="font-semibold hover:underline">{q.customer_name}</Link>
                        {q.is_walkin && <span className="muted">, walk-in</span>}
                      </td>
                      <td className="whitespace-nowrap">{shortDate(q.date)}</td>
                      <td className="whitespace-nowrap"><StatusWord q={q} /></td>
                      <td className="num font-semibold whitespace-nowrap">{money(q.total_amount)}</td>
                      <td className="whitespace-nowrap !py-1">
                        <div className="flex items-center justify-end">
                          <Link href={`/dashboard/quotations/${q.id}`} className="btn-icon-plain" aria-label="View" title="View">
                            <Eye size={19} />
                          </Link>
                          {canEdit && (
                            <Link href={`/dashboard/quotations/${q.id}/edit`} className="btn-icon-plain" aria-label="Edit" title="Edit">
                              <Edit size={19} />
                            </Link>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(q.id, q.quotation_number)}
                              className="btn-icon-plain text-red-700 dark:text-red-400"
                              aria-label="Delete"
                              title="Delete"
                            >
                              <Trash2 size={19} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      <Pagination currentPage={currentPage} totalCount={totalCount} pageSize={pageSize} />
    </div>
  )
}
