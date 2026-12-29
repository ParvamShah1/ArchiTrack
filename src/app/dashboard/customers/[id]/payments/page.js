import { getCustomerWithPaymentDetails, getAccountingCustomer } from '@/app/actions/customers'
import { getPaymentsByCustomer } from '@/app/actions/payments'
import { getSitesByCustomer } from '@/app/actions/sites'
import { getPermissions } from '@/lib/permission-guard'
import { getTenant } from '@/lib/tenant'
import CustomerChallans from './customer-challans'
import { formatDate } from '@/lib/utils'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Hourglass, ChevronRight } from 'lucide-react'
import { isPendingItemsEnabled } from '@/lib/pending-items'
import { getPendingCount } from '@/app/actions/pending-items'
import RecordPaymentButton from './record-payment-button'
import DownloadLedgerButton from './download-ledger-button'
import PaymentFilters from './payment-filters'
import PaymentHistory from './payment-history'
import ReturnsList from '@/components/returns/returns-list'
import { customerPlace } from '@/lib/customer-address'
import { hasModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { getAccountingLedger, getReceiptOptions, getInvoicedChallanCount } from '@/app/actions/receipts'
import { siteName } from '@/lib/site-ledger'
import AccountingLedgerView from './accounting-ledger-view'
import RecordReceiptButton from './record-receipt-button'

export default async function CustomerPaymentsPage({ params, searchParams }) {
  const { id } = await params
  const resolvedSearchParams = await searchParams

  // Extract filter parameters
  const filter = resolvedSearchParams?.filter || 'all'
  const year = resolvedSearchParams?.year
  const startDate = resolvedSearchParams?.startDate
  const endDate = resolvedSearchParams?.endDate
  const siteId = resolvedSearchParams?.site
  // All sites, with the ledger PDF also split by site
  const siteWise = !siteId && resolvedSearchParams?.sitewise === '1'

  // The ledger is owner-only unless the owner gave this member access
  const perms = await getPermissions()
  // Two ledgers: operations (challans) and, for businesses with the accounting
  // module, accounting (tax invoices). Each has its own permission.
  const accountingOn = perms['accounting.ledger'] && await hasModule(MODULES.ACCOUNTING)
  const canOperations = perms['customers.ledger']
  if (!canOperations && !accountingOn) redirect('/dashboard/customers')
  const inAccounting = accountingOn && (!canOperations || resolvedSearchParams?.book === 'accounting')

  if (inAccounting) {
    return (
      <AccountingLedgerPage
        id={id}
        filters={{ filter, year, startDate, endDate, siteId }}
        siteWise={siteWise}
        perms={perms}
        canOperations={canOperations}
        startOpen={resolvedSearchParams?.record === '1'}
        query={resolvedSearchParams}
      />
    )
  }

  const [result, paymentsResult, sites, tenant, invoicedCount] = await Promise.all([
    getCustomerWithPaymentDetails(id, { filter, year, startDate, endDate, siteId }),
    getPaymentsByCustomer(id, { filter, year, startDate, endDate, siteId }),
    getSitesByCustomer(id),
    getTenant(),
    accountingOn ? getInvoicedChallanCount(id) : 0,
  ])

  const selectedSite = siteId ? sites.find(s => s.id === siteId) : null
  // Pending items: what this customer ordered that wasn't in stock
  const pendingCount = isPendingItemsEnabled(tenant) ? await getPendingCount(id) : 0

  if (result.error) {
    return (
      <div className="text-center py-12">
        <p className="text-red-600 dark:text-red-400">{result.error}</p>
        <Link href="/dashboard/customers" className="text-brand hover:text-brand-dark hover:underline mt-4 inline-block font-medium">
          Back to Customers
        </Link>
      </div>
    )
  }

  const { customer, challans, returns = [], total_returned = 0, total_billed, total_paid, total_pending, opening_balance, period_start, period_end } = result
  const payments = paymentsResult.data || []
  const receiptOptions = accountingOn && customer.is_accounting && perms['accounting.receipts'] && perms['customers.payments']
    ? await getReceiptOptions(id) : null
  const accounting = receiptOptions && !receiptOptions.error ? receiptOptions : null

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <Link
          href="/dashboard/customers"
          className="inline-flex items-center gap-2 text-brand hover:text-brand-dark mb-4 font-medium transition-colors"
        >
          <ArrowLeft size={20} />
          Back to Customers
        </Link>

        <div className="flex flex-col lg:flex-row lg:justify-between lg:items-start gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">{customer.name}</h1>
            {customerPlace(customer) && (
              <p className="text-sm text-neutral-700 dark:text-neutral-300 mt-1">{customerPlace(customer)}</p>
            )}
            <p className="text-neutral-600 dark:text-neutral-400 mt-1">Payment tracking and history</p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
            <DownloadLedgerButton
              customer={customer}
              challans={challans}
              payments={payments}
              returns={returns}
              totalReturned={total_returned}
              totalBilled={total_billed}
              totalPaid={total_paid}
              totalPending={total_pending}
              site={selectedSite}
              sites={Array.isArray(sites) ? sites : []}
              siteWise={siteWise}
              tenant={tenant}
              openingBalance={opening_balance ?? null}
              periodStart={period_start ?? null}
              periodEnd={period_end ?? null}
            />
            {perms['customers.payments'] && (
            <RecordPaymentButton
              customerId={id}
              customerName={customer.name}
              totalPending={total_pending}
              challans={challans}
              sites={sites}
            />
            )}
          </div>
        </div>
      </div>

      {accountingOn && (customer.is_accounting || invoicedCount > 0) && <BookTabs id={id} query={resolvedSearchParams} />}

      {pendingCount > 0 && (
        <Link
          href={`/dashboard/challans/pending?customer=${id}`}
          className="mb-6 flex items-center gap-3 px-4 sm:px-5 min-h-[56px] py-3 rounded-2xl border border-amber-200 dark:border-amber-500/20 bg-amber-50 dark:bg-amber-500/10 hover:bg-amber-100 dark:hover:bg-amber-500/15 transition-colors"
        >
          <Hourglass size={20} className="shrink-0 text-amber-600 dark:text-amber-400" />
          <span className="flex-1 text-sm sm:text-base text-neutral-900 dark:text-neutral-100">
            <b>{pendingCount}</b> pending {pendingCount === 1 ? 'item' : 'items'} still to be delivered
          </span>
          <ChevronRight size={20} className="shrink-0 text-neutral-400" />
        </Link>
      )}

      {/* Account Summary with Filters */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 mb-8">
        <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 mb-6">
          <h2 className="text-xl font-bold text-brand">Account Summary</h2>
          <PaymentFilters customerId={id} sites={sites} />
        </div>

        {opening_balance != null && (
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mb-4">
            Carried forward from before {formatDate(period_start)}:{' '}
            <span className={`font-semibold ${opening_balance > 0 ? 'text-orange-600 dark:text-orange-400' : opening_balance < 0 ? 'text-blue-600 dark:text-blue-400' : 'text-neutral-700 dark:text-neutral-300'}`}>
              ₹{Math.abs(opening_balance).toLocaleString('en-IN')}
              {opening_balance > 0 ? ' pending' : opening_balance < 0 ? ' credit' : ''}
            </span>
            . The downloaded ledger includes this as the opening balance.
          </p>
        )}

        {selectedSite && (
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mb-4">
            Billed amount, challans and payment history below are for site <span className="font-medium text-neutral-700 dark:text-neutral-300">{selectedSite.address}{selectedSite.flat_number ? `, ${selectedSite.flat_number}` : ''}</span> (payments recorded against this site or its challans).
            Total paid and pending balance cover the whole account.
          </p>
        )}

        <div className={`grid grid-cols-1 gap-6 ${total_returned > 0 ? 'md:grid-cols-2 xl:grid-cols-4' : 'md:grid-cols-3'}`}>
          <div className="bg-gradient-to-br from-neutral-50 to-neutral-100 dark:bg-none dark:bg-white/[0.04] border border-neutral-200 dark:border-white/10 rounded-xl p-6">
            <p className="text-sm font-medium text-neutral-600 dark:text-neutral-400 mb-2">{selectedSite ? 'Billed (This Site)' : 'Total Billed'}</p>
            <p className="text-3xl font-bold text-neutral-900 dark:text-neutral-100">
              ₹{total_billed.toLocaleString('en-IN')}
            </p>
          </div>

          {total_returned > 0 && (
            <div className="bg-gradient-to-br from-violet-50 to-violet-100 dark:bg-none dark:bg-violet-500/10 border border-violet-200 dark:border-violet-500/30 rounded-xl p-6">
              <p className="text-sm font-medium text-violet-700 dark:text-violet-300 mb-2">{selectedSite ? 'Returned (This Site)' : 'Goods Returned'}</p>
              <p className="text-3xl font-bold text-violet-600 dark:text-violet-400">
                ₹{total_returned.toLocaleString('en-IN')}
              </p>
            </div>
          )}

          <div className="bg-gradient-to-br from-green-50 to-green-100 dark:bg-none dark:bg-green-500/10 border border-green-200 dark:border-green-500/30 rounded-xl p-6">
            <p className="text-sm font-medium text-green-700 dark:text-green-300 mb-2">Total Paid</p>
            <p className="text-3xl font-bold text-green-600 dark:text-green-400">
              ₹{total_paid.toLocaleString('en-IN')}
            </p>
          </div>

          {total_pending < 0 ? (
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 dark:bg-none dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30 rounded-xl p-6">
              <p className="text-sm font-medium text-blue-700 dark:text-blue-300 mb-2">Advance Balance</p>
              <p className="text-3xl font-bold text-blue-600 dark:text-blue-400">
                ₹{Math.abs(total_pending).toLocaleString('en-IN')}
              </p>
            </div>
          ) : (
            <div className="bg-gradient-to-br from-orange-50 to-orange-100 dark:bg-none dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/30 rounded-xl p-6">
              <p className="text-sm font-medium text-orange-700 dark:text-orange-300 mb-2">Total Pending</p>
              <p className="text-3xl font-bold text-orange-600 dark:text-orange-400">
                ₹{total_pending.toLocaleString('en-IN')}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Challans List */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 mb-8">
        <h2 className="text-xl font-bold text-brand mb-4">Challans</h2>
        {invoicedCount > 0 && (
          <p className="text-sm text-neutral-600 dark:text-neutral-400 -mt-2 mb-4">
            {invoicedCount} {invoicedCount === 1 ? 'challan is' : 'challans are'} on tax invoices, so {invoicedCount === 1 ? 'it counts' : 'they count'} in Accounting.
          </p>
        )}

        {challans.length === 0 ? (
          <p className="text-neutral-600 dark:text-neutral-400 text-center py-8">No challans found for this customer</p>
        ) : (
          <CustomerChallans
            challans={challans}
            customerId={id}
            customerName={customer.name}
            tenant={tenant}
          />
        )}
      </div>

      {returns.length > 0 && (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 mb-8">
          <h2 className="text-xl font-bold text-brand mb-1">Goods Returned</h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mb-4">Credited against this customer&apos;s balance.</p>
          <ReturnsList returns={returns} showChallan canDelete={perms['challans.returns_delete']} fromPath={`/dashboard/customers/${id}/payments`} />
        </div>
      )}

      {/* Payment History Section */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
        <h2 className="text-xl font-bold text-brand mb-6">Payment History</h2>
        <PaymentHistory payments={payments} customerId={id} canDelete={perms['customers.payments_delete']} accounting={accounting} />
      </div>
    </div>
  )
}

// Switches ledger and keeps the period and site that are picked
function BookTabs({ id, query, active = 'operations' }) {
  const href = (book) => {
    const params = new URLSearchParams()
    for (const key of ['filter', 'year', 'startDate', 'endDate', 'site', 'sitewise']) {
      if (typeof query?.[key] === 'string') params.set(key, query[key])
    }
    if (book === 'accounting') params.set('book', book)
    const search = params.toString()
    return `/dashboard/customers/${id}/payments${search ? `?${search}` : ''}`
  }
  return (
    <nav aria-label="Ledger" className="mb-6 grid grid-cols-2 sm:inline-grid sm:min-w-[320px] gap-1 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
      {[['operations', 'Operations'], ['accounting', 'Accounting']].map(([book, label]) => (
        <Link
          key={book}
          href={href(book)}
          aria-current={active === book ? 'page' : undefined}
          className={`px-4 py-2.5 rounded-lg text-center text-sm font-medium transition-colors ${
            active === book ? 'bg-brand text-brand-contrast shadow-sm' : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
          }`}
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}

async function AccountingLedgerPage({ id, filters, siteWise, perms, canOperations, startOpen, query }) {
  const canRecord = perms['accounting.receipts']
  const [ledger, details, sites, tenant, options] = await Promise.all([
    getAccountingLedger(id, filters),
    getAccountingCustomer(id),
    getSitesByCustomer(id),
    getTenant(),
    canRecord ? getReceiptOptions(id) : null,
  ])
  const error = ledger.error || details.error || options?.error
  if (error) {
    return (
      <div className="text-center py-12">
        <p className="text-red-600 dark:text-red-400">{error}</p>
        <Link href="/dashboard/customers" className="text-brand hover:underline mt-4 inline-block font-medium">Back to Customers</Link>
      </div>
    )
  }
  const { customer } = details
  const siteList = Array.isArray(sites) ? sites : []
  const site = filters.siteId ? siteList.find(s => s.id === filters.siteId) : null

  return (
    <div>
      <Link
        href={canOperations ? '/dashboard/customers' : '/dashboard/accounting/balances'}
        className="inline-flex items-center gap-2 text-brand hover:text-brand-dark mb-4 font-medium transition-colors"
      >
        <ArrowLeft size={20} />
        {canOperations ? 'Back to Customers' : 'Back to Balances'}
      </Link>
      <div className="flex flex-col lg:flex-row lg:justify-between lg:items-start gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">{customer.name}</h1>
          <p className="text-neutral-600 dark:text-neutral-400 mt-1">
            {[customer.firm_name, customer.gstin && `GSTIN ${customer.gstin}`].filter(Boolean).join(' · ') || 'Tax invoices and receipts'}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
          <DownloadLedgerButton
            book="accounting"
            customer={customer}
            challans={ledger.invoices}
            payments={ledger.receipts.map(r => ({ ...r, notes: [r.receipt_number, r.notes].filter(Boolean).join(' ') }))}
            returns={ledger.credit_notes}
            totalReturned={ledger.total_credited}
            totalBilled={ledger.total_billed}
            totalPaid={ledger.total_paid}
            totalPending={ledger.total_pending}
            site={site}
            sites={siteList}
            siteWise={siteWise}
            tenant={tenant}
            openingBalance={ledger.opening_balance}
            periodStart={ledger.period_start}
            periodEnd={ledger.period_end}
          />
          {canRecord && customer.is_accounting && (
            <RecordReceiptButton
              customerId={id}
              customerName={customer.name}
              options={options}
              sites={siteList}
              startOpen={startOpen}
            />
          )}
        </div>
      </div>

      {canOperations && <BookTabs id={id} query={query} active="accounting" />}
      <AccountingLedgerView
        ledger={ledger}
        siteName={site ? siteName(site) : null}
        filters={<PaymentFilters customerId={id} sites={siteList} />}
      />
    </div>
  )
}
