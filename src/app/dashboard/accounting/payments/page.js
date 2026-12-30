import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { getPermissions, requirePermissionPage } from '@/lib/permission-guard'
import { getSupplierPayments } from '@/app/actions/supplier-payments'
import { formatDate } from '@/lib/utils'
import Link from 'next/link'
import { ArrowLeft, Plus } from 'lucide-react'

const PAGER = 'px-4 py-2.5 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium'

export default async function SupplierPaymentsPage({ searchParams }) {
  await requireModule(MODULES.ACCOUNTING)
  await requirePermissionPage('accounting.ledger')
  const params = await searchParams
  const [{ data: payments, page, hasMore, error }, perms] = await Promise.all([getSupplierPayments({ page: params?.page }), getPermissions()])

  return (
    <div>
      <Link href="/dashboard/accounting"
        className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4">
        <ArrowLeft size={20} /> Back to Accounting
      </Link>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Payments</h1>
          <p className="text-neutral-600 dark:text-neutral-400 mt-1">Money paid to suppliers in accounting</p>
        </div>
        {perms['accounting.payments'] && (
          <Link href="/dashboard/accounting/balances?side=suppliers&pick=1"
            className="flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors">
            <Plus size={20} /> New Payment
          </Link>
        )}
      </div>

      {error ? (
        <p className="text-red-600 dark:text-red-400">{error}</p>
      ) : payments.length === 0 ? (
        <p className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-12 text-center text-neutral-600 dark:text-neutral-400">
          {page > 1 ? 'No more payments' : 'No payments yet'}
        </p>
      ) : (
        <ul className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl divide-y divide-neutral-200 dark:divide-neutral-800">
          {payments.map(r => {
            const cancelled = r.status === 'cancelled'
            return (
              <li key={r.id}>
                <Link href={`/dashboard/accounting/payments/${r.id}`} className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 hover:text-brand">
                  <span className="min-w-0">
                    <span className="block font-mono font-semibold">
                      {r.receipt_number}
                      {cancelled && <span className="ml-2 font-sans text-xs font-medium text-red-600 dark:text-red-400">Cancelled</span>}
                    </span>
                    <span className="block truncate">{r.party_firm_name || r.party_name}</span>
                    <span className="block text-sm text-neutral-600 dark:text-neutral-400">{formatDate(r.receipt_date)} · {r.payment_method}</span>
                  </span>
                  <span className="text-right">
                    <span className={`block font-semibold tabular-nums ${cancelled ? 'line-through text-neutral-400' : ''}`}>₹{Number(r.amount).toLocaleString('en-IN')}</span>
                    {!cancelled && (
                      <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                        {r.allocations.length ? r.allocations.map(a => a.invoice?.invoice_number).join(', ') : 'On account'}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}

      {(page > 1 || hasMore) && (
        <div className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? <Link href={`/dashboard/accounting/payments?page=${page - 1}`} className={PAGER}>Newer</Link> : <span />}
          <span className="text-neutral-600 dark:text-neutral-400">Page {page}</span>
          {hasMore ? <Link href={`/dashboard/accounting/payments?page=${page + 1}`} className={PAGER}>Older</Link> : <span />}
        </div>
      )}
    </div>
  )
}
