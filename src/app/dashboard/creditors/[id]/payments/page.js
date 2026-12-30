import { getCreditorWithPaymentDetails, getCreditorPayments } from '@/app/actions/creditor-payments'
import { getPermissions } from '@/lib/permission-guard'
import { formatDate } from '@/lib/utils'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import RecordCreditorPaymentButton from './record-creditor-payment-button'
import CreditorPaymentFilters from './creditor-payment-filters'
import CreditorPaymentHistory from './creditor-payment-history'
import { hasModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { getSupplierLedger, getSupplierPaymentOptions, getBilledPurchaseCount } from '@/app/actions/supplier-payments'
import { getTenant } from '@/lib/tenant'
import PurchaseReturns from '@/components/returns/purchase-returns'
import BookTabs from '@/components/accounting/book-tabs'
import AccountingLedgerView from '../../../customers/[id]/payments/accounting-ledger-view'
import RecordReceiptButton from '../../../customers/[id]/payments/record-receipt-button'
import DownloadLedgerButton from '../../../customers/[id]/payments/download-ledger-button'

const TABS = ['Creditors', 'Accounting']

export default async function CreditorPaymentsPage({ params, searchParams }) {
  const { id } = await params
  const resolvedSearchParams = await searchParams

  const filter = resolvedSearchParams?.filter || 'all'
  const year = resolvedSearchParams?.year
  const startDate = resolvedSearchParams?.startDate
  const endDate = resolvedSearchParams?.endDate

  // The ledger is owner-only unless the owner gave this member access
  const perms = await getPermissions()
  // Two ledgers: Creditors (purchases) and, with the accounting module,
  // accounting (GST bills). Each has its own permission.
  const accountingOn = perms['accounting.ledger'] && await hasModule(MODULES.ACCOUNTING)
  const canCreditors = perms['creditors.ledger']
  if (!canCreditors && !accountingOn) redirect('/dashboard/creditors')
  if (accountingOn && (!canCreditors || resolvedSearchParams?.book === 'accounting')) {
    return <SupplierLedgerPage id={id} filters={{ filter, year, startDate, endDate }} perms={perms} canCreditors={canCreditors} query={resolvedSearchParams} />
  }

  const [result, paymentsResult, billedCount] = await Promise.all([
    getCreditorWithPaymentDetails(id, { filter, year, startDate, endDate }),
    getCreditorPayments(id, { filter, year, startDate, endDate }),
    accountingOn ? getBilledPurchaseCount(id) : 0,
  ])

  if (result.error) {
    return (
      <div className="text-center py-12">
        <p className="text-red-600 dark:text-red-400">{result.error}</p>
        <Link href="/dashboard/creditors" className="text-brand hover:text-brand-dark hover:underline mt-4 inline-block font-medium">
          Back to Creditors
        </Link>
      </div>
    )
  }

  const { creditor, purchases, returns, total_returned, total_purchased, total_paid, total_pending } = result
  const payments = paymentsResult.data || []
  const options = accountingOn && creditor.is_accounting && payments.length > 0 && perms['accounting.receipts'] && perms['creditors.payments']
    ? await getSupplierPaymentOptions(id) : null

  return (
    <div>
      <div className="mb-8">
        <Link
          href={`/dashboard/creditors/${id}`}
          className="inline-flex items-center gap-2 text-brand hover:text-brand-dark mb-4 font-medium transition-colors"
        >
          <ArrowLeft size={20} />
          Back to Creditor
        </Link>

        <div className="flex justify-between items-start gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-brand">{creditor.name}</h1>
            <p className="text-neutral-600 dark:text-neutral-400 mt-1">Payments made to this creditor</p>
            {creditor.gstin && (
              <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">GSTIN: <span className="font-mono">{creditor.gstin}</span></p>
            )}
          </div>

          {perms['creditors.payments'] && (
          <RecordCreditorPaymentButton
            creditorId={id}
            creditorName={creditor.name}
            totalPending={total_pending}
          />
          )}
        </div>
      </div>

      {accountingOn && (creditor.is_accounting || billedCount > 0) && (
        <BookTabs path={`/dashboard/creditors/${id}/payments`} query={resolvedSearchParams} names={TABS} />
      )}

      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 mb-8">
        <div className="flex justify-between items-center mb-6 flex-wrap gap-3">
          <h2 className="text-xl font-bold text-brand">Account Summary</h2>
          <CreditorPaymentFilters creditorId={id} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-gradient-to-br from-neutral-50 to-neutral-100 dark:bg-none dark:bg-white/[0.04] border border-neutral-200 dark:border-white/10 rounded-xl p-6">
            <p className="text-sm font-medium text-neutral-600 dark:text-neutral-400 mb-2">Total Purchased</p>
            <p className="text-3xl font-bold text-neutral-900 dark:text-neutral-100">
              ₹{total_purchased.toLocaleString('en-IN')}
            </p>
            {total_returned > 0 && <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">₹{total_returned.toLocaleString('en-IN')} returned</p>}
          </div>

          <div className="bg-gradient-to-br from-green-50 to-green-100 dark:bg-none dark:bg-green-500/10 border border-green-200 dark:border-green-500/30 rounded-xl p-6">
            <p className="text-sm font-medium text-green-700 dark:text-green-300 mb-2">Total Paid</p>
            <p className="text-3xl font-bold text-green-600 dark:text-green-400">
              ₹{total_paid.toLocaleString('en-IN')}
            </p>
          </div>

          {total_pending < 0 ? (
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 dark:bg-none dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30 rounded-xl p-6">
              <p className="text-sm font-medium text-blue-700 dark:text-blue-300 mb-2">Advance Paid</p>
              <p className="text-3xl font-bold text-blue-600 dark:text-blue-400">
                ₹{Math.abs(total_pending).toLocaleString('en-IN')}
              </p>
            </div>
          ) : (
            <div className="bg-gradient-to-br from-orange-50 to-orange-100 dark:bg-none dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/30 rounded-xl p-6">
              <p className="text-sm font-medium text-orange-700 dark:text-orange-300 mb-2">Pending to Pay</p>
              <p className="text-3xl font-bold text-orange-600 dark:text-orange-400">
                ₹{total_pending.toLocaleString('en-IN')}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 mb-8">
        <h2 className="text-xl font-bold text-brand mb-4">Purchases</h2>
        {billedCount > 0 && (
          <p className="text-sm text-neutral-600 dark:text-neutral-400 -mt-2 mb-4">
            {billedCount} {billedCount === 1 ? 'purchase is' : 'purchases are'} on GST bills, so {billedCount === 1 ? 'it counts' : 'they count'} in Accounting.
          </p>
        )}
        {purchases.length === 0 ? (
          <p className="text-neutral-600 dark:text-neutral-400 text-center py-8">No purchases recorded for this creditor</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-neutral-200 dark:border-neutral-800">
                <tr>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Purchase #</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Date</th>
                  <th className="text-right py-3 px-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Subtotal</th>
                  <th className="text-right py-3 px-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Total</th>
                  <th className="text-center py-3 px-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {purchases.map((p) => (
                  <tr key={p.id} className="hover:bg-neutral-50 dark:hover:bg-white/5">
                    <td className="py-3 px-4 font-medium text-neutral-900 dark:text-neutral-100">
                      {p.purchase_number || <span className="text-neutral-400 dark:text-neutral-500">—</span>}
                    </td>
                    <td className="py-3 px-4 text-neutral-700 dark:text-neutral-300">{formatDate(p.date)}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-neutral-700 dark:text-neutral-300">₹{parseFloat(p.subtotal).toLocaleString('en-IN')}</td>
                    <td className="py-3 px-4 text-right font-semibold text-neutral-900 dark:text-neutral-100">₹{parseFloat(p.total_amount).toLocaleString('en-IN')}</td>
                    <td className="py-3 px-4 text-center">
                      <Link
                        href={`/dashboard/purchases/${p.id}`}
                        className="text-brand hover:text-brand-dark text-sm font-medium hover:underline transition-colors"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {returns.length > 0 && (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 mb-8">
          <h2 className="text-xl font-bold text-brand">Returned goods</h2>
          <PurchaseReturns returns={returns} />
        </div>
      )}

      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
        <h2 className="text-xl font-bold text-brand mb-6">Payment History</h2>
        <CreditorPaymentHistory payments={payments} creditorId={id} canDelete={perms['creditors.payments_delete']} accounting={options && !options.error ? options : null} />
      </div>
    </div>
  )
}

async function SupplierLedgerPage({ id, filters, perms, canCreditors, query }) {
  const canRecord = perms['accounting.receipts']
  const [result, options, tenant] = await Promise.all([
    getSupplierLedger(id, filters),
    canRecord ? getSupplierPaymentOptions(id) : null,
    getTenant(),
  ])
  const error = result.error || options?.error
  if (error) {
    return (
      <div className="text-center py-12">
        <p className="text-red-600 dark:text-red-400">{error}</p>
        <Link href="/dashboard/creditors" className="text-brand hover:underline mt-4 inline-block font-medium">Back to Creditors</Link>
      </div>
    )
  }
  const { supplier, ledger } = result

  return (
    <div>
      <Link
        href={canCreditors ? `/dashboard/creditors/${id}` : '/dashboard/accounting/balances?side=suppliers'}
        className="inline-flex items-center gap-2 text-brand hover:text-brand-dark mb-4 font-medium transition-colors"
      >
        <ArrowLeft size={20} />
        {canCreditors ? 'Back to Creditor' : 'Back to Balances'}
      </Link>
      <div className="flex flex-col lg:flex-row lg:justify-between lg:items-start gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">{supplier.name}</h1>
          <p className="text-neutral-600 dark:text-neutral-400 mt-1">
            {[supplier.firm_name, supplier.gstin && `GSTIN ${supplier.gstin}`].filter(Boolean).join(' · ') || 'GST bills and payments'}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
          <DownloadLedgerButton
            book="supplier"
            customer={supplier}
            challans={ledger.invoices}
            payments={ledger.receipts.map(r => ({ ...r, notes: [r.receipt_number, r.notes].filter(Boolean).join(' ') }))}
            returns={ledger.credit_notes}
            totalReturned={ledger.total_credited}
            totalBilled={ledger.total_billed}
            totalPaid={ledger.total_paid}
            totalPending={ledger.total_pending}
            tenant={tenant}
            openingBalance={ledger.opening_balance}
            periodStart={ledger.period_start}
            periodEnd={ledger.period_end}
          />
          {canRecord && supplier.is_accounting && (
            <RecordReceiptButton supplier customerId={id} customerName={supplier.name} options={options} startOpen={query?.record === '1'} />
          )}
        </div>
      </div>

      {canCreditors && <BookTabs path={`/dashboard/creditors/${id}/payments`} query={query} active="accounting" names={TABS} />}
      <AccountingLedgerView supplier ledger={ledger} filters={<CreditorPaymentFilters creditorId={id} />} />
    </div>
  )
}
