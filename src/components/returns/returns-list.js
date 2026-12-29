'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Trash2, PackageCheck, PackageX, Printer } from 'lucide-react'
import { deleteChallanReturn } from '@/app/actions/returns'
import { formatDate } from '@/lib/utils'

const money = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN')}`
const qty = (n) => (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })

/**
 * Goods returns, newest first. Used on the challan page and the customer ledger.
 *   showChallan — link each return to its challan (ledger view)
 *   creditNotes — on an invoiced challan: { [return id]: { id, note_number } }
 *   canDelete   — owner only (the server checks too)
 */
export default function ReturnsList({ returns, showChallan = false, creditNotes = null, canDelete = false, fromPath = null }) {
  const [deletingId, setDeletingId] = useState(null)
  const router = useRouter()

  async function handleDelete(ret) {
    const stockNote = ret.restocked ? ' The returned quantities will be taken back out of stock.' : ''
    if (!confirm(`Delete return ${ret.return_number}? ${creditNotes ? '' : `The credit of ${money(ret.total_amount)} will be removed from the customer's ledger.`}${stockNote}`)) return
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
    <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
      {returns.map((ret) => {
        const items = ret.challan_return_items || []
        const challanHref = `/dashboard/challans/${ret.challan_id}${fromPath ? `?from=${encodeURIComponent(fromPath)}` : ''}`
        const printHref = `/dashboard/challans/${ret.challan_id}/return/${ret.id}${fromPath ? `?from=${encodeURIComponent(fromPath)}` : ''}`
        return (
          <div key={ret.id} className="py-3 flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-semibold text-neutral-900 dark:text-neutral-100">{ret.return_number}</span>
                <span className="text-sm text-neutral-600 dark:text-neutral-400">{formatDate(ret.return_date)}</span>
                <span className="font-semibold text-violet-600 dark:text-violet-400">{money(ret.total_amount)}{!creditNotes && ' credit'}</span>
                {showChallan && ret.challan?.challan_number && (
                  <Link href={challanHref} className="text-sm font-medium text-brand hover:underline">
                    Challan #{ret.challan.challan_number}
                  </Link>
                )}
              </div>
              {creditNotes && (
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  {creditNotes[ret.id]
                    ? <>Credit note <Link href={`/dashboard/accounting/credit-notes/${creditNotes[ret.id].id}`} className="font-mono font-medium text-brand hover:underline">{creditNotes[ret.id].note_number}</Link></>
                    : 'No credit note for this return'}
                </p>
              )}
              {items.length > 0 && (
                <ul className="mt-1 text-sm text-neutral-700 dark:text-neutral-300">
                  {items.map((it, i) => (
                    <li key={it.id || i}>
                      {qty(it.quantity)} × {it.description}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-1 inline-flex items-center gap-1 text-xs text-neutral-500 dark:text-neutral-400">
                {ret.restocked
                  ? <><PackageCheck size={14} /> Added back to stock</>
                  : <><PackageX size={14} /> Not added to stock</>}
              </p>
              {ret.reason && (
                <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-0.5">{ret.reason}</p>
              )}
            </div>
            <Link
              href={printHref}
              className="flex-shrink-0 inline-flex items-center gap-2 min-h-[44px] px-3 text-sm font-medium text-brand hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
              aria-label={`Print return ${ret.return_number}`}
            >
              <Printer size={18} />
              Print
            </Link>
            {canDelete && (
              <button
                onClick={() => handleDelete(ret)}
                disabled={deletingId === ret.id}
                className="flex-shrink-0 inline-flex items-center justify-center w-11 h-11 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg disabled:opacity-50 transition-colors"
                aria-label={`Delete return ${ret.return_number}`}
              >
                <Trash2 size={18} />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
