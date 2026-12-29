'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Eye, Edit, Trash2, CheckCircle2, Clock, Star } from 'lucide-react'
import { deleteChallan, setSignedCopyReceived } from '@/app/actions/challans'
import { useRouter } from 'next/navigation'
import Pagination from '@/app/components/pagination'
import SearchInput from '@/app/components/search-input'
import Modal from '@/components/modal'

// Walk-in receipt only part paid at the counter (advance above zero, below
// total) → star; the hover text shows the amount still due.
function PendingStar({ challan }) {
  if (!challan.is_walkin) return null
  const paid = Number(challan.advance_paid) || 0
  const due = (Number(challan.total_amount) || 0) - paid
  if (!(paid > 0 && due > 0.005)) return null
  const label = `Payment pending: ₹${due.toFixed(2)} due`
  return (
    <span title={label} aria-label={label} className="inline-flex align-middle ml-1.5 text-red-500">
      <Star size={15} fill="currentColor" />
    </span>
  )
}

// On a tax invoice: it counts in accounting and can't be edited
function InvoiceTag({ challan }) {
  if (!challan.tax_invoice) return null
  return (
    <span className="mt-1 block w-fit font-sans text-xs bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 px-2 py-0.5 rounded-full font-medium">
      Tax invoice {challan.tax_invoice.invoice_number}
    </span>
  )
}

export default function ChallanList({ challans, canEdit = false, canDelete = false, currentPage, totalCount, pageSize, trackSignedChallans, highlightPendingReceipts, hasSearch }) {
  const router = useRouter()
  const [togglingId, setTogglingId] = useState(null)
  // Delete popup: { id, number, restoreStock, busy, error }
  const [deleting, setDeleting] = useState(null)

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

  function handleDelete(id, challanNumber) {
    setDeleting({ id, number: challanNumber, restoreStock: false, busy: false, error: '' })
  }

  async function confirmDelete() {
    setDeleting(d => ({ ...d, busy: true, error: '' }))
    const result = await deleteChallan(deleting.id, { restoreStock: deleting.restoreStock })
    if (result.error) return setDeleting(d => ({ ...d, busy: false, error: result.error }))
    setDeleting(null)
    if (result.warning) alert(result.warning)
    router.refresh()
  }

  const colSpan = trackSignedChallans ? 7 : 6

  return (
    <div className="space-y-4">
    <SearchInput placeholder="Search by challan no., customer, or salesperson..." />
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
      {/* Mobile: stacked cards */}
      <div className="md:hidden divide-y divide-neutral-200 dark:divide-neutral-800">
        {challans.length === 0 ? (
          <p className="px-4 py-12 text-center text-neutral-500 dark:text-neutral-400">
            {hasSearch ? 'No challans match your search' : 'No challans yet'}
          </p>
        ) : (
          challans.map((challan) => (
            <div key={challan.id} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono font-semibold">#{challan.challan_number}{highlightPendingReceipts && <PendingStar challan={challan} />}</p>
                  <InvoiceTag challan={challan} />
                  <p className="text-neutral-900 dark:text-neutral-100 truncate">
                    {challan.customer_name}
                    {challan.is_walkin && (
                      <span className="ml-2 text-xs bg-amber-100 text-amber-700 dark:text-amber-300 px-2 py-0.5 rounded-full font-medium">
                        Walk-in
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-neutral-600 dark:text-neutral-400">
                    {new Date(challan.date).toLocaleDateString('en-IN')} · {challan.items_count ?? (challan.challan_items?.length || 0)} items
                  </p>
                </div>
                <p className="flex-shrink-0 font-semibold text-right">₹{challan.total_amount?.toFixed(2) || '0.00'}</p>
              </div>
              <div className="flex items-center justify-between gap-2">
                {trackSignedChallans ? (
                  <button
                    onClick={() => handleToggleSigned(challan)}
                    disabled={!canEdit || togglingId === challan.id}
                    title={canEdit ? 'Tap to toggle' : undefined}
                    className={`inline-flex items-center gap-1.5 text-sm px-3 py-2 rounded-full font-medium transition-colors disabled:cursor-default ${
                      challan.signed_copy_received
                        ? 'bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-400'
                        : 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400'
                    } ${canEdit ? 'hover:opacity-80' : ''} ${togglingId === challan.id ? 'opacity-50' : ''}`}
                  >
                    {challan.signed_copy_received ? (
                      <><CheckCircle2 size={15} /> Received</>
                    ) : (
                      <><Clock size={15} /> Pending</>
                    )}
                  </button>
                ) : <span />}
                <div className="flex items-center gap-1">
                  <Link
                    prefetch={false}
                    href={`/dashboard/challans/${challan.id}`}
                    className="inline-flex items-center justify-center w-11 h-11 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-lg transition-colors"
                    title="View/Print"
                  >
                    <Eye size={19} />
                  </Link>
                  {canEdit && !challan.tax_invoice && (
                    <Link
                      prefetch={false}
                      href={`/dashboard/challans/${challan.id}/edit`}
                      className="inline-flex items-center justify-center w-11 h-11 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-lg transition-colors"
                      title="Edit"
                    >
                      <Edit size={19} />
                    </Link>
                  )}
                  {canDelete && (
                    <button
                      onClick={() => handleDelete(challan.id, challan.challan_number)}
                      className="inline-flex items-center justify-center w-11 h-11 hover:bg-red-100 text-red-600 dark:text-red-400 rounded-lg transition-colors"
                      title="Delete"
                    >
                      <Trash2 size={19} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop: table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full">
          <thead className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
            <tr>
              <th className="px-6 py-4 text-left text-sm font-semibold whitespace-nowrap">Challan No.</th>
              <th className="px-6 py-4 text-left text-sm font-semibold whitespace-nowrap">Customer (M/s)</th>
              <th className="px-6 py-4 text-left text-sm font-semibold whitespace-nowrap">Date</th>
              <th className="px-6 py-4 text-left text-sm font-semibold whitespace-nowrap">Items</th>
              <th className="px-6 py-4 text-right text-sm font-semibold whitespace-nowrap">Total Amount</th>
              {trackSignedChallans && (
                <th className="px-6 py-4 text-center text-sm font-semibold whitespace-nowrap">Signed Copy</th>
              )}
              <th className="px-6 py-4 text-right text-sm font-semibold whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {challans.length === 0 ? (
              <tr>
                <td colSpan={colSpan} className="px-6 py-12 text-center text-neutral-500 dark:text-neutral-400">
                  {hasSearch ? 'No challans match your search' : 'No challans yet'}
                </td>
              </tr>
            ) : (
            challans.map((challan) => (
              <tr key={challan.id} className="hover:bg-neutral-50 dark:hover:bg-white/5">
                <td className="px-6 py-4 font-mono font-semibold whitespace-nowrap">#{challan.challan_number}{highlightPendingReceipts && <PendingStar challan={challan} />}<InvoiceTag challan={challan} /></td>
                <td className="px-6 py-4 whitespace-nowrap">
                  {challan.customer_name}
                  {challan.is_walkin && (
                    <span className="ml-2 text-xs bg-amber-100 text-amber-700 dark:text-amber-300 px-2 py-0.5 rounded-full font-medium">
                      Walk-in
                    </span>
                  )}
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  {new Date(challan.date).toLocaleDateString('en-IN')}
                </td>
                <td className="px-6 py-4 text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                  {challan.items_count ?? (challan.challan_items?.length || 0)} items
                </td>
                <td className="px-6 py-4 text-right font-semibold whitespace-nowrap">
                  ₹{challan.total_amount?.toFixed(2) || '0.00'}
                </td>
                {trackSignedChallans && (
                  <td className="px-6 py-4 text-center whitespace-nowrap">
                    <button
                      onClick={() => handleToggleSigned(challan)}
                      disabled={!canEdit || togglingId === challan.id}
                      title={canEdit ? 'Click to toggle' : undefined}
                      className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full font-medium transition-colors disabled:cursor-default ${
                        challan.signed_copy_received
                          ? 'bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-400'
                          : 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400'
                      } ${canEdit ? 'hover:opacity-80' : ''} ${togglingId === challan.id ? 'opacity-50' : ''}`}
                    >
                      {challan.signed_copy_received ? (
                        <>
                          <CheckCircle2 size={13} />
                          Received
                        </>
                      ) : (
                        <>
                          <Clock size={13} />
                          Pending
                        </>
                      )}
                    </button>
                  </td>
                )}
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="flex items-center justify-end gap-2">
                    <Link
                      prefetch={false}
                      href={`/dashboard/challans/${challan.id}`}
                      className="p-2 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-lg transition-colors"
                      title="View/Print"
                    >
                      <Eye size={18} />
                    </Link>
                    {canEdit && !challan.tax_invoice && (
                      <Link
                        prefetch={false}
                        href={`/dashboard/challans/${challan.id}/edit`}
                        className="p-2 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-lg transition-colors"
                        title="Edit"
                      >
                        <Edit size={18} />
                      </Link>
                    )}
                    {canDelete && (
                      <button
                        onClick={() => handleDelete(challan.id, challan.challan_number)}
                        className="p-2 hover:bg-red-100 text-red-600 dark:text-red-400 rounded-lg transition-colors"
                        title="Delete"
                      >
                        <Trash2 size={18} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            )))}
          </tbody>
        </table>
      </div>
    </div>
    <Pagination currentPage={currentPage} totalCount={totalCount} pageSize={pageSize} />

    {deleting && (
      <Modal onClose={() => { if (!deleting.busy) setDeleting(null) }}>
        <h2 className="text-lg font-bold text-neutral-900 dark:text-white">Delete challan #{deleting.number}?</h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">The challan is removed for good and can&apos;t be brought back.</p>
        <label className="mt-4 flex items-start gap-3 p-3 rounded-xl border border-neutral-200 dark:border-neutral-700 cursor-pointer">
          <input
            type="checkbox"
            checked={deleting.restoreStock}
            disabled={deleting.busy}
            onChange={(e) => setDeleting(d => ({ ...d, restoreStock: e.target.checked }))}
            className="mt-0.5 w-5 h-5 accent-[var(--color-brand)]"
          />
          <span>
            <span className="block text-sm font-medium text-neutral-900 dark:text-white">Put the stock back</span>
            <span className="block text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Adds this challan&apos;s quantities back to Inventory, in the warehouse they came from. Leave it off if the goods were delivered.
            </span>
          </span>
        </label>
        {deleting.error && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{deleting.error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setDeleting(null)} disabled={deleting.busy}
            className="px-4 min-h-[44px] rounded-xl font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-white/5 disabled:opacity-50">
            Cancel
          </button>
          <button type="button" onClick={confirmDelete} disabled={deleting.busy}
            className="px-4 min-h-[44px] rounded-xl font-medium bg-red-600 text-white hover:bg-red-700 disabled:opacity-50">
            {deleting.busy ? 'Deleting…' : 'Delete challan'}
          </button>
        </div>
      </Modal>
    )}
    </div>
  )
}
