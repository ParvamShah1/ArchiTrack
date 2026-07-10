import { getCustomerWithPaymentDetails } from '@/app/actions/customers'
import { getPaymentsByCustomer } from '@/app/actions/payments'
import { getSitesByCustomer } from '@/app/actions/sites'
import { getUserRole } from '@/app/actions/auth'
import { formatDate } from '@/lib/utils'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import RecordPaymentButton from './record-payment-button'
import DownloadLedgerButton from './download-ledger-button'
import PaymentFilters from './payment-filters'
import PaymentHistory from './payment-history'

export default async function CustomerPaymentsPage({ params, searchParams }) {
  const { id } = await params
  const resolvedSearchParams = await searchParams

  // Extract filter parameters
  const filter = resolvedSearchParams?.filter || 'all'
  const year = resolvedSearchParams?.year
  const startDate = resolvedSearchParams?.startDate
  const endDate = resolvedSearchParams?.endDate
  const siteId = resolvedSearchParams?.site

  // Fetch role, customer details + payments concurrently — role check still gates rendering below
  const [userRole, result, paymentsResult, sites] = await Promise.all([
    getUserRole(),
    getCustomerWithPaymentDetails(id, { filter, year, startDate, endDate, siteId }),
    getPaymentsByCustomer(id, { filter, year, startDate, endDate }),
    getSitesByCustomer(id),
  ])

  const selectedSite = siteId ? sites.find(s => s.id === siteId) : null

  if (userRole !== 'owner') {
    redirect('/dashboard/customers')
  }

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

  const { customer, challans, total_billed, total_paid, total_pending } = result
  const payments = paymentsResult.data || []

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
            <p className="text-neutral-600 dark:text-neutral-400 mt-1">Payment tracking and history</p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
            <DownloadLedgerButton
              customer={customer}
              challans={challans}
              payments={payments}
              totalBilled={total_billed}
              totalPaid={total_paid}
              totalPending={total_pending}
              site={selectedSite}
            />
            <RecordPaymentButton
              customerId={id}
              customerName={customer.name}
              totalPending={total_pending}
            />
          </div>
        </div>
      </div>

      {/* Account Summary with Filters */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 mb-8">
        <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 mb-6">
          <h2 className="text-xl font-bold text-brand">Account Summary</h2>
          <PaymentFilters customerId={id} sites={sites} />
        </div>

        {selectedSite && (
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mb-4">
            Billed amount and challans below are for site <span className="font-medium text-neutral-700 dark:text-neutral-300">{selectedSite.address}{selectedSite.flat_number ? `, ${selectedSite.flat_number}` : ''}</span>.
            Payments and pending balance cover the whole account.
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-gradient-to-br from-neutral-50 to-neutral-100 dark:bg-none dark:bg-white/[0.04] border border-neutral-200 dark:border-white/10 rounded-xl p-6">
            <p className="text-sm font-medium text-neutral-600 dark:text-neutral-400 mb-2">{selectedSite ? 'Billed (This Site)' : 'Total Billed'}</p>
            <p className="text-3xl font-bold text-neutral-900 dark:text-neutral-100">
              ₹{total_billed.toLocaleString('en-IN')}
            </p>
          </div>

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

        {challans.length === 0 ? (
          <p className="text-neutral-600 dark:text-neutral-400 text-center py-8">No challans found for this customer</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-neutral-200 dark:border-neutral-800">
                <tr>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Challan #</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Date</th>
                  <th className="text-right py-3 px-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Amount</th>
                  <th className="text-center py-3 px-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {challans.map((challan) => (
                  <tr key={challan.id} className="hover:bg-neutral-50 dark:hover:bg-white/5">
                    <td className="py-3 px-4 font-medium text-neutral-900 dark:text-neutral-100">
                      {challan.challan_number}
                    </td>
                    <td className="py-3 px-4 text-neutral-700 dark:text-neutral-300">
                      {formatDate(challan.date)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-neutral-900 dark:text-neutral-100">
                      ₹{parseFloat(challan.total_amount).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <Link
                        href={`/dashboard/challans/${challan.id}?from=/dashboard/customers/${id}/payments`}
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

      {/* Payment History Section */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
        <h2 className="text-xl font-bold text-brand mb-6">Payment History</h2>
        <PaymentHistory payments={payments} customerId={id} />
      </div>
    </div>
  )
}
