'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { Eye, Edit, Trash2 } from 'lucide-react'
import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { deleteQuotation } from '@/app/actions/quotations'
import Pagination from '@/app/components/pagination'
import { money, shortDate } from '@/app/(main)/dashboard/challans/challan-figures'
import QuotationSearch from './quotation-search'

const pickedRow = 'lg:[&>td]:!bg-[color-mix(in_srgb,var(--color-brand)_40%,#FAF7FE)] lg:dark:[&>td]:!bg-white/10'

export default function QuotationList({ quotations, canEdit = false, canDelete = false, currentPage, totalCount, pageSize, hasSearch, selectedId = null, panel = null }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isOpening, startOpening] = useTransition()
  const [clickedId, setClickedId] = useState(null)
  const openId = isOpening ? clickedId : selectedId
  // Filters the quotations loaded on this page (status and walk-in come with each row)
  const [filter, setFilter] = useState('all')

  async function handleDelete(id, quotationNumber) {
    if (!confirm(`Delete quotation #${quotationNumber}? This cannot be undone.`)) return
    const result = await deleteQuotation(id)
    if (result.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  // Computer: a click on a row shows that quotation beside the list
  function openBeside(id) {
    if (id === openId || !window.matchMedia('(min-width: 1024px)').matches) return
    const params = new URLSearchParams(searchParams.toString())
    params.set('open', id)
    setClickedId(id)
    startOpening(() => router.replace(`${pathname}?${params}`, { scroll: false }))
  }

  const hasWalkin = quotations.some(q => q.is_walkin)
  const chips = [
    { key: 'all', label: 'All' },
    { key: 'draft', label: 'Draft', wide: 'Not converted' },
    { key: 'converted', label: 'Converted', wide: 'Turned into challans' },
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
      <div className="md:hidden"><QuotationSearch /></div>
      <div className="tabs">
        {chips.map(c => (
          <button key={c.key} type="button" className="tab" aria-pressed={activeFilter === c.key} onClick={() => setFilter(c.key)}>
            {c.wide ? (
              <>
                <span className="md:hidden">{c.label}</span>
                <span className="hidden md:inline">{c.wide}</span>
              </>
            ) : c.label}
          </button>
        ))}
      </div>
      {activeFilter !== 'all' && morePages && (
        <p className="text-[15px] max-md:text-[13px] muted -mt-1">Showing matches from this page only.</p>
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
                  <span className="text-[15px] max-md:text-[13px]">
                    {q.converted_to_challan_id
                      ? <span className="muted font-semibold">Converted</span>
                      : <span className="status-warn">Draft</span>}
                  </span>
                </span>
              </Link>
            ))}
          </div>

          {/* Computer: table, with the picked quotation beside it when there is room */}
          <div className="hidden md:grid items-start gap-[18px] lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_460px]">
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>No.</th>
                    <th>Customer</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th className="num">Total</th>
                    <th className="lg:hidden"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map(q => (
                    <tr
                      key={q.id}
                      onClick={(e) => { if (!e.target.closest('a, button')) openBeside(q.id) }}
                      className={`lg:cursor-pointer ${openId === q.id ? pickedRow : ''}`}
                    >
                      <td className="font-semibold whitespace-nowrap">
                        <Link href={`/dashboard/quotations/${q.id}`} className="hover:underline">{q.quotation_number}</Link>
                      </td>
                      <td>
                        <button type="button" onClick={() => openBeside(q.id)} className="hidden lg:inline text-left">{q.customer_name}</button>
                        <span className="lg:hidden">{q.customer_name}</span>
                        {q.is_walkin && <span className="muted">, walk-in</span>}
                      </td>
                      <td className="whitespace-nowrap">{shortDate(q.date)}</td>
                      <td className="whitespace-nowrap">
                        {q.converted_to_challan_id ? 'Challan made' : <span className="status-warn">Not converted</span>}
                      </td>
                      <td className="num whitespace-nowrap">{money(q.total_amount)}</td>
                      <td className="whitespace-nowrap !py-1 lg:hidden">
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
          <div className={`hidden lg:block sticky top-[146px] transition-opacity ${isOpening ? 'opacity-50' : ''}`}>{panel}</div>
          </div>
        </>
      )}
      <Pagination currentPage={currentPage} totalCount={totalCount} pageSize={pageSize} />
    </div>
  )
}
