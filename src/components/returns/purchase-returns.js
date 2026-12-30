'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Trash2, Printer } from 'lucide-react'
import { deletePurchaseReturn } from '@/app/actions/purchase-returns'
import { formatDate } from '@/lib/utils'

const money = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN')}`

/**
 * Goods sent back to a supplier, on a purchase or in the Creditors ledger.
 * debitNotes: on a purchase that is on a GST bill, { [return id]: { id, note_number } }.
 */
export default function PurchaseReturns({ returns, debitNotes = null, canDelete = false }) {
  const router = useRouter()
  const [deleting, setDeleting] = useState(null)
  const [error, setError] = useState('')

  async function remove(r) {
    if (!confirm(`Delete return ${r.return_number}?${r.from_stock ? ' Its goods go back into stock.' : ''}`)) return
    setDeleting(r.id)
    setError('')
    try {
      const result = await deletePurchaseReturn(r.id)
      if (result?.error) setError(result.error)
      else router.refresh()
    } catch {
      setError('Could not reach the server. Check the connection and try again.')
    }
    setDeleting(null)
  }

  return (
    <>
      {error && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
        {returns.map(r => (
          <li key={r.id} className="py-3 flex items-start justify-between gap-3">
            <div className="min-w-0 text-sm">
              <p><b>{r.return_number}</b> · {formatDate(r.return_date)} · <b className="tabular-nums">{money(r.total_amount)}</b></p>
              {r.purchase && (
                <Link href={`/dashboard/purchases/${r.purchase.id}`} className="font-medium text-brand hover:underline">
                  Purchase {r.purchase.purchase_number ? `#${r.purchase.purchase_number}` : ''}
                </Link>
              )}
              <p className="text-neutral-700 dark:text-neutral-300 break-words">{r.items.map(i => `${Number(i.quantity)} × ${i.description}`).join(', ')}</p>
              {r.reason && <p className="text-neutral-600 dark:text-neutral-400 break-words">{r.reason}</p>}
              {!r.from_stock && <p className="text-neutral-600 dark:text-neutral-400">Stock not changed</p>}
              {debitNotes && (
                <p className="text-neutral-600 dark:text-neutral-400">
                  {debitNotes[r.id]
                    ? <>Debit note <Link href={`/dashboard/accounting/debit-notes/${debitNotes[r.id].id}`} className="font-mono font-medium text-brand hover:underline">{debitNotes[r.id].note_number}</Link></>
                    : 'No debit note for this return'}
                </p>
              )}
            </div>
            <div className="flex shrink-0">
              <Link href={`/dashboard/purchases/${r.purchase_id}/return/${r.id}`} aria-label={`Print return ${r.return_number}`}
                className="inline-flex items-center justify-center w-11 h-11 text-brand hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg">
                <Printer size={18} />
              </Link>
              {canDelete && (
                <button type="button" onClick={() => remove(r)} disabled={deleting === r.id} aria-label={`Delete return ${r.return_number}`}
                  className="inline-flex items-center justify-center w-11 h-11 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg disabled:opacity-50">
                  <Trash2 size={18} />
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
