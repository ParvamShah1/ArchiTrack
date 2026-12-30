import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { getPermissions } from '@/lib/permission-guard'
import { getDebitNotes, getWaitingPurchaseReturns } from '@/app/actions/debit-notes'
import { DEBIT_REASONS } from '@/lib/debit-note'
import { billLabel } from '@/lib/supplier-ledger'
import { formatDate } from '@/lib/utils'
import Link from 'next/link'
import { ArrowLeft, Plus } from 'lucide-react'

const PAGER = 'px-4 py-2.5 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium'
const CARD = 'bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl'

export default async function DebitNotesPage({ searchParams }) {
  await requireModule(MODULES.ACCOUNTING)
  const [params, perms] = await Promise.all([searchParams, getPermissions()])
  const canMake = perms['accounting.credit_notes']
  const [{ data: notes, page, hasMore, error }, waiting] = await Promise.all([
    getDebitNotes({ page: params?.page }),
    canMake ? getWaitingPurchaseReturns() : { data: [] },
  ])

  return (
    <div>
      <Link href="/dashboard/accounting"
        className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4">
        <ArrowLeft size={20} /> Back to Accounting
      </Link>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Debit Notes</h1>
          <p className="text-neutral-600 dark:text-neutral-400 mt-1">Lower a supplier&apos;s GST bill for goods sent back or a reduced rate</p>
        </div>
        {canMake && (
          <Link href="/dashboard/accounting/debit-notes/create"
            className="flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors">
            <Plus size={20} /> New Debit Note
          </Link>
        )}
      </div>

      {waiting.error && <p className="mb-6 text-red-600 dark:text-red-400">{waiting.error}</p>}
      {page === 1 && waiting.data.length > 0 && (
        <section className="mb-8 bg-white dark:bg-neutral-900 border border-amber-300 dark:border-amber-500/40 rounded-2xl p-4 sm:p-6">
          <h2 className="text-lg font-bold text-brand">Returns waiting for a debit note ({waiting.data.length})</h2>
          <ul className="mt-2 divide-y divide-neutral-200 dark:divide-neutral-800">
            {waiting.data.map(r => (
              <li key={r.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium truncate">{r.supplier}</p>
                  <p className="text-sm text-neutral-600 dark:text-neutral-400">
                    {r.number} · {formatDate(r.date)} · Bill <span className="font-mono">{r.bill}</span>
                  </p>
                  <p className="text-sm text-neutral-700 dark:text-neutral-300 break-words">{r.goods.join(', ')}</p>
                </div>
                <Link href={`/dashboard/accounting/debit-notes/create?bill=${r.bill_id}&return=${r.id}`}
                  className="shrink-0 text-center px-4 py-2.5 border border-brand text-brand rounded-xl text-sm font-medium hover:bg-brand/10">
                  Make debit note
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {error ? (
        <p className="text-red-600 dark:text-red-400">{error}</p>
      ) : notes.length === 0 ? (
        <p className={`${CARD} p-12 text-center text-neutral-600 dark:text-neutral-400`}>
          {page > 1 ? 'No more debit notes' : 'No debit notes yet'}
        </p>
      ) : (
        <ul className={`${CARD} divide-y divide-neutral-200 dark:divide-neutral-800`}>
          {notes.map(n => {
            const cancelled = n.status === 'cancelled'
            return (
              <li key={n.id}>
                <Link href={`/dashboard/accounting/debit-notes/${n.id}`} className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 hover:text-brand">
                  <span className="min-w-0">
                    <span className="block font-mono font-semibold">
                      {n.note_number}
                      {cancelled && <span className="ml-2 font-sans text-xs font-medium text-red-600 dark:text-red-400">Cancelled</span>}
                    </span>
                    <span className="block truncate">{n.bill.supplier_firm_name || n.bill.supplier_name}</span>
                    <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                      {formatDate(n.note_date)} · {DEBIT_REASONS[n.reason_code]}{!cancelled && !n.supplier_note_no && ' · Their credit note not entered'}
                    </span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className={`block font-semibold tabular-nums ${cancelled ? 'line-through text-neutral-400' : ''}`}>₹{Number(n.total_amount).toLocaleString('en-IN')}</span>
                    <span className="block text-sm font-mono text-neutral-600 dark:text-neutral-400">{billLabel(n.bill)}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}

      {(page > 1 || hasMore) && (
        <div className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? <Link href={`/dashboard/accounting/debit-notes?page=${page - 1}`} className={PAGER}>Newer</Link> : <span />}
          <span className="text-neutral-600 dark:text-neutral-400">Page {page}</span>
          {hasMore ? <Link href={`/dashboard/accounting/debit-notes?page=${page + 1}`} className={PAGER}>Older</Link> : <span />}
        </div>
      )}
    </div>
  )
}
