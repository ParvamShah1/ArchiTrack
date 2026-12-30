import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { can } from '@/lib/permission-guard'
import { getPurchaseBills } from '@/app/actions/purchase-bills'
import { getBillPayments } from '@/app/actions/supplier-payments'
import PaymentStatus from '../sales/payment-status'
import { formatDate } from '@/lib/utils'
import Link from 'next/link'
import { ArrowLeft, Plus, ShoppingBag } from 'lucide-react'

const PAGER = 'px-4 py-2.5 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium'
const Cancelled = () => <span className="ml-2 font-sans text-xs font-medium text-red-600 dark:text-red-400">Cancelled</span>

export default async function PurchaseBillsPage({ searchParams }) {
  await requireModule(MODULES.ACCOUNTING)
  const params = await searchParams
  const [{ data: bills, page, hasMore, error }, canCreate] = await Promise.all([
    getPurchaseBills({ page: params?.page }),
    can('accounting.create'),
  ])
  const payments = await getBillPayments(bills.filter(b => b.status !== 'cancelled'))
  const amount = (b) => `₹${Number(b.total_amount).toLocaleString('en-IN')}`
  const struck = (b) => b.status === 'cancelled' ? 'line-through text-neutral-400' : ''

  return (
    <div>
      <div className="mb-8">
        <Link href="/dashboard/accounting"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4">
          <ArrowLeft size={20} /> Back to Accounting
        </Link>
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Purchase</h1>
            <p className="text-neutral-600 dark:text-neutral-400 mt-1">GST bills from your suppliers</p>
          </div>
          {canCreate && (
            <Link href="/dashboard/accounting/purchase/create"
              className="flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors">
              <Plus size={20} /> New Bill
            </Link>
          )}
        </div>
      </div>

      {error ? (
        <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
      ) : bills.length === 0 ? (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-12 text-center">
          <ShoppingBag size={48} className="mx-auto text-neutral-400 dark:text-neutral-500 mb-4" />
          <p className="text-neutral-600 dark:text-neutral-400 text-lg">{page > 1 ? 'No more bills' : 'No GST bills yet'}</p>
          {page === 1 && (
            <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
              Open a purchase and press Make GST bill, or enter one here with New Bill.
            </p>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
          <div className="md:hidden divide-y divide-neutral-200 dark:divide-neutral-800">
            {bills.map(b => (
              <Link key={b.id} href={`/dashboard/accounting/purchase/${b.id}`} className="block p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-neutral-900 dark:text-neutral-100 truncate">{b.supplier_firm_name || b.supplier_name}</p>
                    <p className="text-sm text-neutral-600 dark:text-neutral-400">
                      {b.supplier_invoice_no ? `Bill ${b.supplier_invoice_no}` : 'No bill number'} · {formatDate(b.supplier_invoice_date)}
                    </p>
                    <p className="font-mono text-sm">{b.entry_number}{b.status === 'cancelled' && <Cancelled />}</p>
                  </div>
                  <div className="flex-shrink-0 text-right">
                    <p className={`font-semibold tabular-nums ${struck(b)}`}>{amount(b)}</p>
                    <PaymentStatus payment={payments?.[b.id]} />
                  </div>
                </div>
              </Link>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
                <tr>
                  {['Entry No.', 'Entry date', 'Supplier', 'Supplier bill', 'GSTIN'].map(h => (
                    <th key={h} className="text-left px-6 py-4 text-sm font-semibold whitespace-nowrap">{h}</th>
                  ))}
                  <th className="text-right px-6 py-4 text-sm font-semibold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {bills.map(b => (
                  <tr key={b.id} className="hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
                    <td className="px-6 py-4 font-mono font-semibold whitespace-nowrap">
                      <Link href={`/dashboard/accounting/purchase/${b.id}`} className="hover:text-brand">{b.entry_number}</Link>
                      {b.status === 'cancelled' && <Cancelled />}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">{formatDate(b.entry_date)}</td>
                    <td className="px-6 py-4">{b.supplier_firm_name || b.supplier_name}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {b.supplier_invoice_no || '—'}
                      <span className="block text-xs text-neutral-500 dark:text-neutral-400">{formatDate(b.supplier_invoice_date)}</span>
                    </td>
                    <td className="px-6 py-4 font-mono text-sm whitespace-nowrap">
                      {b.supplier_gstin || '—'}
                      {b.is_igst && <span className="ml-2 text-xs text-neutral-500">IGST</span>}
                    </td>
                    <td className={`px-6 py-4 text-right font-semibold tabular-nums whitespace-nowrap`}>
                      <span className={struck(b)}>{amount(b)}</span>
                      <PaymentStatus payment={payments?.[b.id]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(page > 1 || hasMore) && (
        <div className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? <Link href={`/dashboard/accounting/purchase?page=${page - 1}`} className={PAGER}>Newer</Link> : <span />}
          <span className="text-neutral-600 dark:text-neutral-400">Page {page}</span>
          {hasMore ? <Link href={`/dashboard/accounting/purchase?page=${page + 1}`} className={PAGER}>Older</Link> : <span />}
        </div>
      )}
    </div>
  )
}
