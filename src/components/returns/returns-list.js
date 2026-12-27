'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Trash2, Printer } from 'lucide-react'
import { deleteChallanReturn } from '@/app/actions/returns'
import { formatDate } from '@/lib/utils'

const money = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN')}`
const qty = (n) => (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })

/**
 * Goods returns, newest first. Used on the challan page and the customer ledger.
 *   showChallan — link each return to its challan (ledger view)
 *   canDelete   — owner only (the server checks too)
 */
export default function ReturnsList({ returns, showChallan = false, canDelete = false, fromPath = null }) {
  const [deletingId, setDeletingId] = useState(null)
  const router = useRouter()

  async function handleDelete(ret) {
    const stockNote = ret.restocked ? ' The returned quantities will be taken back out of stock.' : ''
    if (!confirm(`Delete return ${ret.return_number}? The credit of ${money(ret.total_amount)} will be removed from the customer's ledger.${stockNote}`)) return
    setDeletingId(ret.id)
    const result = await deleteChallanReturn(ret.id)
    if (result.error) {
      alert(`Error: ${result.error}`)
      setDeletingId(null)
    } else {
      router.refresh()
    }
  }

  return (
    <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
      {returns.map((ret) => {
        const items = ret.challan_return_items || []
        const challanHref = `/dashboard/challans/${ret.challan_id}${fromPath ? `?from=${encodeURIComponent(fromPath)}` : ''}`
        const printHref = `/dashboard/challans/${ret.challan_id}/return/${ret.id}${fromPath ? `?from=${encodeURIComponent(fromPath)}` : ''}`
        return (
          <div key={ret.id} className="py-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="row-title">{ret.return_number}</span>
                <span className="row-value shrink-0">{money(ret.total_amount)} credit</span>
              </div>
              <p className="row-sub">
                {formatDate(ret.return_date)}
                {showChallan && ret.challan?.challan_number && (
                  <>, <Link href={challanHref} className="link">Challan #{ret.challan.challan_number}</Link></>
                )}
              </p>
              {items.length > 0 && (
                <ul className="mt-1.5 text-[15px] max-md:text-[13px] tabular-nums">
                  {items.map((it, i) => (
                    <li key={it.id || i}>
                      {qty(it.quantity)} × {it.description}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-1.5 row-sub">
                {ret.restocked ? 'Added back to stock' : 'Not added to stock'}
              </p>
              {ret.reason && <p className="row-sub">{ret.reason}</p>}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href={printHref}
                className="btn btn-secondary btn-sm min-h-[44px]"
                aria-label={`Print return ${ret.return_number}`}
              >
                <Printer size={18} />
                Print
              </Link>
              {canDelete && (
                <button
                  type="button"
                  onClick={() => handleDelete(ret)}
                  disabled={deletingId === ret.id}
                  className="btn-icon-plain text-red-700 dark:text-red-400"
                  aria-label={`Delete return ${ret.return_number}`}
                >
                  <Trash2 size={18} />
                </button>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
