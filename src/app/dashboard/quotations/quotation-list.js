'use client'

import Link from 'next/link'
import { Eye, Edit, Trash2, ArrowRightLeft, CheckCircle2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { deleteQuotation } from '@/app/actions/quotations'
import Pagination from '@/app/components/pagination'
import SearchInput from '@/app/components/search-input'

export default function QuotationList({ quotations, userRole, currentPage, totalCount, pageSize, hasSearch }) {
  const canEdit = userRole !== 'viewer'
  const canDelete = userRole === 'owner'
  const router = useRouter()

  async function handleDelete(id, quotationNumber) {
    if (!confirm(`Delete quotation #${quotationNumber}? This cannot be undone.`)) return
    const result = await deleteQuotation(id)
    if (result.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  return (
    <div className="space-y-4">
      <SearchInput placeholder="Search by quotation no., customer, or phone..." />
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
        {/* Mobile: stacked cards */}
        <div className="md:hidden divide-y divide-neutral-200 dark:divide-neutral-800">
          {quotations.length === 0 && (
            <p className="px-4 py-12 text-center text-neutral-500 dark:text-neutral-400">
              {hasSearch ? 'No quotations match your search' : 'No quotations yet'}
            </p>
          )}
          {quotations.map((q) => (
            <div key={q.id} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono font-semibold">#{q.quotation_number}</p>
                  <p className="text-neutral-900 dark:text-neutral-100 truncate">
                    {q.customer_name}
                    {q.is_walkin && (
                      <span className="ml-2 text-xs bg-amber-100 text-amber-700 dark:text-amber-300 px-2 py-0.5 rounded-full font-medium">
                        Walk-in
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-neutral-600 dark:text-neutral-400">
                    {new Date(q.date).toLocaleDateString('en-IN')}
                  </p>
                </div>
                <p className="flex-shrink-0 font-semibold text-right">₹{Number(q.total_amount || 0).toFixed(2)}</p>
              </div>
              <div className="flex items-center justify-between gap-2">
                {q.converted_to_challan_id ? (
                  <span className="inline-flex items-center gap-1 text-xs bg-green-100 text-green-700 dark:bg-green-500/10 dark:text-green-300 px-2 py-0.5 rounded-full font-medium">
                    <CheckCircle2 size={12} />
                    Converted
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs bg-neutral-100 text-neutral-700 dark:bg-white/5 dark:text-neutral-300 px-2 py-0.5 rounded-full font-medium">
                    Draft
                  </span>
                )}
                <div className="flex items-center gap-1">
                  <Link
                    href={`/dashboard/quotations/${q.id}`}
                    className="inline-flex items-center justify-center w-11 h-11 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-lg transition-colors"
                    title="View"
                  >
                    <Eye size={19} />
                  </Link>
                  {canEdit && (
                    <Link
                      href={`/dashboard/quotations/${q.id}/edit`}
                      className="inline-flex items-center justify-center w-11 h-11 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-lg transition-colors"
                      title="Edit"
                    >
                      <Edit size={19} />
                    </Link>
                  )}
                  {canDelete && (
                    <button
                      onClick={() => handleDelete(q.id, q.quotation_number)}
                      className="inline-flex items-center justify-center w-11 h-11 hover:bg-red-100 text-red-600 dark:text-red-400 rounded-lg transition-colors"
                      title="Delete"
                    >
                      <Trash2 size={19} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop: table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full">
            <thead className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
              <tr>
                <th className="px-6 py-4 text-left text-sm font-semibold whitespace-nowrap">Quotation No.</th>
                <th className="px-6 py-4 text-left text-sm font-semibold whitespace-nowrap">Customer (M/s)</th>
                <th className="px-6 py-4 text-left text-sm font-semibold whitespace-nowrap">Date</th>
                <th className="px-6 py-4 text-left text-sm font-semibold whitespace-nowrap">Status</th>
                <th className="px-6 py-4 text-right text-sm font-semibold whitespace-nowrap">Total Amount</th>
                <th className="px-6 py-4 text-right text-sm font-semibold whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {quotations.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-neutral-500 dark:text-neutral-400">
                    {hasSearch ? 'No quotations match your search' : 'No quotations yet'}
                  </td>
                </tr>
              )}
              {quotations.map((q) => (
                <tr key={q.id} className="hover:bg-neutral-50 dark:hover:bg-white/5">
                  <td className="px-6 py-4 font-mono font-semibold whitespace-nowrap">#{q.quotation_number}</td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {q.customer_name}
                    {q.is_walkin && (
                      <span className="ml-2 text-xs bg-amber-100 text-amber-700 dark:text-amber-300 px-2 py-0.5 rounded-full font-medium">
                        Walk-in
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {new Date(q.date).toLocaleDateString('en-IN')}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {q.converted_to_challan_id ? (
                      <span className="inline-flex items-center gap-1 text-xs bg-green-100 text-green-700 dark:bg-green-500/10 dark:text-green-300 px-2 py-0.5 rounded-full font-medium">
                        <CheckCircle2 size={12} />
                        Converted
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs bg-neutral-100 text-neutral-700 dark:bg-white/5 dark:text-neutral-300 px-2 py-0.5 rounded-full font-medium">
                        Draft
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right font-semibold whitespace-nowrap">
                    ₹{Number(q.total_amount || 0).toFixed(2)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        href={`/dashboard/quotations/${q.id}`}
                        className="p-2 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-lg transition-colors"
                        title="View"
                      >
                        <Eye size={18} />
                      </Link>
                      {canEdit && (
                        <Link
                          href={`/dashboard/quotations/${q.id}/edit`}
                          className="p-2 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-lg transition-colors"
                          title="Edit"
                        >
                          <Edit size={18} />
                        </Link>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => handleDelete(q.id, q.quotation_number)}
                          className="p-2 hover:bg-red-100 text-red-600 dark:text-red-400 rounded-lg transition-colors"
                          title="Delete"
                        >
                          <Trash2 size={18} />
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
      <Pagination currentPage={currentPage} totalCount={totalCount} pageSize={pageSize} />
    </div>
  )
}
