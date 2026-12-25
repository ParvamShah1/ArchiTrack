'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Eye, Edit, Trash2 } from 'lucide-react'
import { setSignedCopyReceived } from '@/app/actions/challans'
import { useRouter } from 'next/navigation'
import Pagination from '@/app/components/pagination'
import DeleteChallanModal from './delete-challan-modal'
import ChallanSearch from './challan-search'

const money = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const shortDate = (d) => {
  const date = new Date(d)
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })
}
const itemsCount = (c) => c.items_count ?? (c.challan_items?.length || 0)

// Walk-in receipt only part paid at the counter (advance above zero, below
// total): the amount still due. 0 for everything else.
function receiptDue(challan) {
  if (!challan.is_walkin) return 0
  const paid = Number(challan.advance_paid) || 0
  const due = (Number(challan.total_amount) || 0) - paid
  return paid > 0 && due > 0.005 ? due : 0
}

// Walk-in receipt paid in full at the counter
function receiptPaid(challan) {
  if (!challan.is_walkin) return false
  const paid = Number(challan.advance_paid) || 0
  return paid > 0 && (Number(challan.total_amount) || 0) - paid <= 0.005
}

function PaidWord({ challan }) {
  const due = receiptDue(challan)
  if (due > 0) return <span className="status-warn text-[15px]">{money(due)} due</span>
  if (receiptPaid(challan)) return <span className="status-ok text-[15px]">Paid</span>
  return null
}

export default function ChallanList({
  challans, canEdit = false, canDelete = false, currentPage, totalCount, pageSize,
  trackSignedChallans, highlightPendingReceipts, hasSearch, walkinOn = false, today = '', children,
}) {
  const router = useRouter()
  const [togglingId, setTogglingId] = useState(null)
  const [deleting, setDeleting] = useState(null) // { id, number }
  const [filter, setFilter] = useState('all')

  async function handleToggleSigned(challan) {
    setTogglingId(challan.id)
    const result = await setSignedCopyReceived(challan.id, !challan.signed_copy_received)
    setTogglingId(null)
    if (result.error) {
      alert('Error: ' + result.error)
    } else {
      router.refresh()
    }
  }

  // Filters work on the challans already loaded for this page
  const filters = [
    { key: 'all', label: 'All' },
    trackSignedChallans && { key: 'unsigned', label: 'Not signed' },
    highlightPendingReceipts && { key: 'due', label: 'Payment due' },
    (walkinOn || challans.some(c => c.is_walkin)) && { key: 'walkin', label: 'Walk-in' },
  ].filter(Boolean)

  const shown = useMemo(() => challans.filter(c => {
    if (filter === 'unsigned') return !c.signed_copy_received
    if (filter === 'due') return receiptDue(c) > 0
    if (filter === 'walkin') return c.is_walkin
    return true
  }), [challans, filter])

  // Rows in the order they came, under a heading each time the date changes
  const groups = useMemo(() => {
    const out = []
    for (const c of shown) {
      const last = out[out.length - 1]
      if (last && last.date === c.date) last.rows.push(c)
      else out.push({ date: c.date, rows: [c] })
    }
    return out
  }, [shown])

  const emptyText = filter !== 'all'
    ? 'No challans on this page fit this filter.'
    : hasSearch ? 'No challans match your search.' : 'No challans yet.'

  const colSpan = trackSignedChallans ? 7 : 6

  return (
    <div className="flex flex-col gap-4">
      <ChallanSearch placeholder="Search challan no., customer or salesperson" />

      {filters.length > 1 && (
        <div className="chips">
          {filters.map(f => (
            <button key={f.key} type="button" className="chip" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
              {f.label}
            </button>
          ))}
        </div>
      )}

      {children}

      {/* Phone: rows under date headings */}
      <div className="md:hidden flex flex-col gap-4">
        {groups.length === 0 ? (
          <p className="muted py-8 text-center">{emptyText}</p>
        ) : (
          groups.map((g, gi) => (
            <section key={`${g.date}-${gi}`} className="flex flex-col gap-2.5">
              <h2 className="section-title">{g.date === today ? 'Today' : shortDate(g.date)}</h2>
              <div className="list-card">
                {g.rows.map(challan => (
                  <Link
                    key={challan.id}
                    prefetch={false}
                    href={`/dashboard/challans/${challan.id}`}
                    className="row"
                  >
                    <span className="flex-1 min-w-0 flex flex-col gap-px">
                      <span className="row-title">{challan.customer_name}</span>
                      <span className="row-sub">
                        #{challan.challan_number}, {shortDate(challan.date)}
                        {challan.is_walkin && ', walk-in'}
                        {trackSignedChallans && !challan.signed_copy_received && <>, <span className="status-warn">not signed</span></>}
                      </span>
                    </span>
                    <span className="shrink-0 flex flex-col items-end text-right">
                      <span className="row-value">{money(challan.total_amount)}</span>
                      {highlightPendingReceipts && <PaidWord challan={challan} />}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          ))
        )}
      </div>

      {/* Computer: table */}
      <div className="hidden md:block card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>No.</th>
                <th>Customer</th>
                <th>Date</th>
                <th>Items</th>
                {trackSignedChallans && <th>Signed copy</th>}
                <th className="num">Total</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 ? (
                <tr>
                  <td colSpan={colSpan} className="py-10 text-center muted">{emptyText}</td>
                </tr>
              ) : (
                shown.map(challan => (
                  <tr key={challan.id}>
                    <td className="whitespace-nowrap font-semibold">
                      <Link prefetch={false} href={`/dashboard/challans/${challan.id}`} className="hover:underline underline-offset-[3px]">
                        {challan.challan_number}
                      </Link>
                    </td>
                    <td>
                      {challan.customer_name}
                      {challan.is_walkin && <span className="muted">, walk-in</span>}
                    </td>
                    <td className="whitespace-nowrap">{shortDate(challan.date)}</td>
                    <td className="whitespace-nowrap muted">{itemsCount(challan)}</td>
                    {trackSignedChallans && (
                      <td className="whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleToggleSigned(challan)}
                          disabled={!canEdit || togglingId === challan.id}
                          title={canEdit ? 'Click to change' : undefined}
                          className={`inline-flex items-center min-h-[36px] disabled:cursor-default ${challan.signed_copy_received ? 'status-ok' : 'status-warn'} ${canEdit ? 'hover:underline underline-offset-[3px]' : ''} ${togglingId === challan.id ? 'opacity-50' : ''}`}
                        >
                          {challan.signed_copy_received ? 'Signed' : 'Not signed'}
                        </button>
                      </td>
                    )}
                    <td className="num whitespace-nowrap">
                      <span className="font-semibold">{money(challan.total_amount)}</span>
                      {highlightPendingReceipts && (receiptDue(challan) > 0 || receiptPaid(challan)) && (
                        <span className="block"><PaidWord challan={challan} /></span>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          prefetch={false}
                          href={`/dashboard/challans/${challan.id}`}
                          className="btn-icon-plain"
                          title="View or print"
                          aria-label={`View challan ${challan.challan_number}`}
                        >
                          <Eye size={19} />
                        </Link>
                        {canEdit && (
                          <Link
                            prefetch={false}
                            href={`/dashboard/challans/${challan.id}/edit`}
                            className="btn-icon-plain"
                            title="Edit"
                            aria-label={`Edit challan ${challan.challan_number}`}
                          >
                            <Edit size={19} />
                          </Link>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleting({ id: challan.id, number: challan.challan_number })}
                            className="btn-icon-plain text-red-700 dark:text-red-400"
                            title="Delete"
                            aria-label={`Delete challan ${challan.challan_number}`}
                          >
                            <Trash2 size={19} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Pagination currentPage={currentPage} totalCount={totalCount} pageSize={pageSize} />

      {deleting && (
        <DeleteChallanModal
          id={deleting.id}
          number={deleting.number}
          onClose={() => setDeleting(null)}
          onDeleted={() => { setDeleting(null); router.refresh() }}
        />
      )}
    </div>
  )
}
