import { getCreditorWithPaymentDetails, getCreditorPayments } from '@/app/actions/creditor-payments'
import { getPermissions } from '@/lib/permission-guard'
import { formatDate } from '@/lib/utils'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import ScreenHeader from '@/components/ui/screen-header'
import RecordCreditorPaymentButton from './record-creditor-payment-button'
import CreditorPaymentFilters from './creditor-payment-filters'
import CreditorPaymentHistory from './creditor-payment-history'

export default async function CreditorPaymentsPage({ params, searchParams }) {
  const { id } = await params
  const resolvedSearchParams = await searchParams

  const filter = resolvedSearchParams?.filter || 'all'
  const year = resolvedSearchParams?.year
  const startDate = resolvedSearchParams?.startDate
  const endDate = resolvedSearchParams?.endDate

  // The ledger is owner-only unless the owner gave this member access
  const perms = await getPermissions()
  if (!perms['creditors.ledger']) redirect('/dashboard/creditors')

  const [result, paymentsResult] = await Promise.all([
    getCreditorWithPaymentDetails(id, { filter, year, startDate, endDate }),
    getCreditorPayments(id, { filter, year, startDate, endDate }),
  ])

  if (result.error) {
    return (
      <div>
        <ScreenHeader back="/dashboard/creditors" backLabel="Back to creditors" title="Creditor" />
        <p className="status-bad">{result.error}</p>
      </div>
    )
  }

  const { creditor, purchases, total_purchased, total_paid, total_pending } = result
  const payments = paymentsResult.data || []
  const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`

  return (
    <div className="md:max-w-4xl">
      <ScreenHeader
        back={`/dashboard/creditors/${id}`}
        backLabel="Back to the creditor"
        title={creditor.name}
        sub={creditor.gstin ? `GSTIN ${creditor.gstin}` : undefined}
      />

      <div className="flex flex-col gap-5">
        <div className="hero flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-col gap-2">
            <span className="hero-label">{total_pending < 0 ? 'Advance paid' : 'You have to pay'}</span>
            <span className="hero-value">{rupees(Math.abs(total_pending))}</span>
          </div>
          {perms['creditors.payments'] && (
            <RecordCreditorPaymentButton
              creditorId={id}
              creditorName={creditor.name}
              totalPending={total_pending}
            />
          )}
        </div>

        <CreditorPaymentFilters creditorId={id} />

        <section className="flex flex-col gap-2.5">
          <h2 className="section-title">Account summary</h2>
          <div className="list-card">
            <div className="row !min-h-[56px]">
              <span className="flex-1 muted">Purchased</span>
              <span className="row-value">{rupees(total_purchased)}</span>
            </div>
            <div className="row !min-h-[56px]">
              <span className="flex-1 muted">Paid</span>
              <span className="row-value">{rupees(total_paid)}</span>
            </div>
            <div className="row !min-h-[56px]">
              <span className="flex-1 muted">{total_pending < 0 ? 'Advance paid' : 'Pending to pay'}</span>
              <span className={`row-value ${total_pending > 0 ? 'status-warn' : ''}`}>{rupees(Math.abs(total_pending))}</span>
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-2.5">
          <h2 className="section-title">Purchases</h2>
          {purchases.length === 0 ? (
            <p className="muted">No purchases recorded for this creditor.</p>
          ) : (
            <>
              <div className="list-card md:hidden">
                {purchases.map((p) => (
                  <Link key={p.id} href={`/dashboard/purchases/${p.id}`} className="row">
                    <span className="flex-1 min-w-0 flex flex-col gap-px">
                      <span className="row-title">{p.purchase_number || 'Purchase'}</span>
                      <span className="row-sub">{formatDate(p.date)}</span>
                    </span>
                    <span className="shrink-0 flex flex-col items-end text-right">
                      <span className="row-value">{rupees(parseFloat(p.total_amount))}</span>
                      <span className="row-sub tabular-nums">Subtotal {rupees(parseFloat(p.subtotal))}</span>
                    </span>
                  </Link>
                ))}
              </div>
              <div className="card overflow-hidden hidden md:block">
                <div className="overflow-x-auto">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>Bill</th>
                        <th>Date</th>
                        <th className="num">Subtotal</th>
                        <th className="num">Total</th>
                        <th className="num">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {purchases.map((p) => (
                        <tr key={p.id}>
                          <td className="font-semibold">{p.purchase_number || '—'}</td>
                          <td className="muted whitespace-nowrap">{formatDate(p.date)}</td>
                          <td className="num muted">{rupees(parseFloat(p.subtotal))}</td>
                          <td className="num font-semibold">{rupees(parseFloat(p.total_amount))}</td>
                          <td className="num">
                            <Link href={`/dashboard/purchases/${p.id}`} className="btn btn-ghost btn-sm">View</Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </section>

        <section className="flex flex-col gap-2.5">
          <h2 className="section-title">Payments</h2>
          <CreditorPaymentHistory payments={payments} creditorId={id} canDelete={perms['creditors.payments_delete']} />
        </section>
      </div>
    </div>
  )
}
