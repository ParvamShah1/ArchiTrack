import { getCustomerWithPaymentDetails } from '@/app/actions/customers'
import { getPaymentsByCustomer } from '@/app/actions/payments'
import { getSitesByCustomer } from '@/app/actions/sites'
import { getSalespersons } from '@/app/actions/salespersons'
import { getPermissions } from '@/lib/permission-guard'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled, hasWholesaleFeature } from '@/lib/features'
import CustomerChallans from './customer-challans'
import { formatDate, formatPhone } from '@/lib/utils'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Phone, Pencil, Plus } from 'lucide-react'
import { isPendingItemsEnabled } from '@/lib/pending-items'
import { getPendingCount } from '@/app/actions/pending-items'
import RecordPaymentButton from './record-payment-button'
import DownloadLedgerButton from './download-ledger-button'
import PaymentFilters from './payment-filters'
import PaymentHistory from './payment-history'
import ReturnsList from '@/components/returns/returns-list'
import DeleteCustomerButton from '../../delete-button'
import ScreenHeader from '@/components/ui/screen-header'
import { RowLink } from '@/components/ui/hub'
import { customerPlace } from '@/lib/customer-address'

const money = (n) => `₹${Math.abs(Number(n) || 0).toLocaleString('en-IN')}`
const siteName = (s) => `${s.address}${s.flat_number ? `, ${s.flat_number}` : ''}`

export default async function CustomerPaymentsPage({ params, searchParams }) {
  const { id } = await params
  const resolvedSearchParams = await searchParams

  // Extract filter parameters
  const filter = resolvedSearchParams?.filter || 'all'
  const year = resolvedSearchParams?.year
  const startDate = resolvedSearchParams?.startDate
  const endDate = resolvedSearchParams?.endDate
  const siteId = resolvedSearchParams?.site

  // The ledger is owner-only unless the owner gave this member access
  const perms = await getPermissions()
  if (!perms['customers.ledger']) redirect('/dashboard/customers')

  const [result, paymentsResult, sitesResult, tenant] = await Promise.all([
    getCustomerWithPaymentDetails(id, { filter, year, startDate, endDate, siteId }),
    getPaymentsByCustomer(id, { filter, year, startDate, endDate, siteId }),
    getSitesByCustomer(id),
    getTenant(),
  ])
  const sites = Array.isArray(sitesResult) ? sitesResult : []

  const selectedSite = siteId ? sites.find(s => s.id === siteId) : null
  // Pending items: what this customer ordered that wasn't in stock
  const pendingCount = isPendingItemsEnabled(tenant) ? await getPendingCount(id) : 0

  if (result.error) {
    return (
      <div className="max-w-4xl">
        <ScreenHeader back="/dashboard/customers" backLabel="Back to customers" title="Customer" />
        <p className="status-bad">{result.error}</p>
      </div>
    )
  }

  const { customer, challans, returns = [], total_returned = 0, total_billed, total_paid, total_pending, opening_balance, period_start, period_end } = result
  const payments = paymentsResult.data || []

  const showSites = isFeatureEnabled(tenant, 'sites') && perms['sites.view']
  const showStation = hasWholesaleFeature(tenant)
  // Names of the salespersons linked to this customer
  const salespersonIds = customer.salesperson_ids || []
  const salespersonNames = isFeatureEnabled(tenant, 'salespersons') && salespersonIds.length > 0
    ? (await getSalespersons()).filter(s => salespersonIds.includes(s.id)).map(s => s.name)
    : null

  const facts = [
    { label: 'Phone', value: customer.phone ? formatPhone(customer.phone) : '' },
    { label: 'Email', value: customer.email },
    { label: 'GSTIN', value: customer.gstin },
    ...(showStation ? [{ label: 'Station', value: customer.station }] : []),
    ...(salespersonNames ? [{ label: 'Salesperson', value: salespersonNames.join(', ') }] : []),
  ]

  return (
    <div className="max-w-4xl flex flex-col gap-5">
      <ScreenHeader
        back="/dashboard/customers"
        backLabel="Back to customers"
        title={customer.name}
        sub={customerPlace(customer) || undefined}
      />

      <div className="hero flex flex-col gap-2 -mt-1">
        <span className="hero-label">{total_pending < 0 ? 'Paid in advance' : 'Still to pay'}</span>
        <span className="hero-value">{money(total_pending)}</span>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap gap-2.5">
        {perms['customers.payments'] && (
          <RecordPaymentButton
            customerId={id}
            customerName={customer.name}
            totalPending={total_pending}
            challans={challans}
            sites={sites}
          />
        )}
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
          tenant={tenant}
          openingBalance={opening_balance ?? null}
          periodStart={period_start ?? null}
          periodEnd={period_end ?? null}
        />
        {customer.phone && (
          <a href={`tel:${customer.phone}`} className="btn btn-secondary">
            <Phone size={18} />
            Call
          </a>
        )}
        {perms['customers.edit'] && (
          <Link href={`/dashboard/customers/${id}/edit`} className="btn btn-secondary">
            <Pencil size={18} />
            Edit
          </Link>
        )}
      </div>

      {pendingCount > 0 && (
        <div className="list-card">
          <RowLink
            href={`/dashboard/challans/pending?customer=${id}`}
            title="Pending items"
            hint="Still to be delivered"
            badge={pendingCount}
          />
        </div>
      )}

      {/* Period and site: what the summary and the lists below cover */}
      <PaymentFilters customerId={id} sites={sites} />

      <section className="flex flex-col gap-2.5">
        <h2 className="section-title">Account summary</h2>
        <div className="list-card">
          {opening_balance != null && (
            <div className="row">
              <span className="flex-1 min-w-0 flex flex-col gap-px">
                <span className="row-title">Carried forward</span>
                <span className="row-sub">From before {formatDate(period_start)}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="row-value">{money(opening_balance)}</span>
                {opening_balance > 0 && <span className="status-warn text-[15px]"> pending</span>}
                {opening_balance < 0 && <span className="status-ok text-[15px]"> credit</span>}
              </span>
            </div>
          )}
          <div className="row">
            <span className="flex-1 row-title">{selectedSite ? 'Billed, this site' : 'Billed'}</span>
            <span className="row-value">{money(total_billed)}</span>
          </div>
          <div className="row">
            <span className="flex-1 row-title">{selectedSite ? 'Goods returned, this site' : 'Goods returned'}</span>
            <span className="row-value">{money(total_returned)}</span>
          </div>
          <div className="row">
            <span className="flex-1 row-title">Paid</span>
            <span className="row-value">{money(total_paid)}</span>
          </div>
          <div className="row">
            <span className="flex-1 row-title">{total_pending < 0 ? 'Advance today' : 'Pending today'}</span>
            <span className={`row-value ${total_pending < 0 ? 'status-ok' : total_pending > 0 ? 'status-warn' : ''}`}>{money(total_pending)}</span>
          </div>
        </div>
        {opening_balance != null && (
          <p className="text-[15px] muted">The downloaded ledger shows the carried forward amount as its opening balance.</p>
        )}
        {selectedSite && (
          <p className="text-[15px] muted">
            Billed, challans and payments below are for site <span className="font-semibold">{siteName(selectedSite)}</span> (payments taken against this site or its challans).
            Paid and pending cover the whole account.
          </p>
        )}
      </section>

      {/* Challans */}
      {challans.length === 0 ? (
        <section className="flex flex-col gap-2.5">
          <h2 className="section-title">Challans</h2>
          <p className="muted">No challans for this customer.</p>
        </section>
      ) : (
        <CustomerChallans
          challans={challans}
          customerId={id}
          customerName={customer.name}
          tenant={tenant}
        />
      )}

      {returns.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <h2 className="section-title">Goods returned</h2>
          <div className="card px-4 py-1">
            <ReturnsList returns={returns} showChallan canDelete={perms['challans.returns_delete']} fromPath={`/dashboard/customers/${id}/payments`} />
          </div>
          <p className="text-[15px] muted">Taken off this customer&apos;s balance.</p>
        </section>
      )}

      <section className="flex flex-col gap-2.5">
        <h2 className="section-title">Payments</h2>
        <PaymentHistory payments={payments} customerId={id} canDelete={perms['customers.payments_delete']} />
      </section>

      {showSites && (
        <section className="flex flex-col gap-2.5">
          <h2 className="section-title">Sites</h2>
          {sites.length > 0 ? (
            <div className="list-card">
              {sites.map(s => {
                const laminates = s.laminate_entries?.[0]?.count
                return (
                  <RowLink
                    key={s.id}
                    href={`/dashboard/sites/${s.id}`}
                    title={siteName(s)}
                    hint={laminates != null ? `${laminates} ${laminates === 1 ? 'laminate' : 'laminates'}` : undefined}
                  />
                )
              })}
            </div>
          ) : (
            <p className="muted">No sites for this customer.</p>
          )}
          {perms['sites.create'] && (
            <Link href={`/dashboard/sites/new?customer=${id}`} className="btn btn-secondary self-start">
              <Plus size={18} />
              Add a site
            </Link>
          )}
        </section>
      )}

      <section className="flex flex-col gap-2.5">
        <h2 className="section-title">Contact</h2>
        <div className="list-card">
          {facts.map(f => (
            <div key={f.label} className="row min-h-[56px]">
              <span className="flex-1 muted text-[17px]">{f.label}</span>
              <span className={`text-[17px] text-right break-all ${f.value ? 'font-semibold' : 'muted'}`}>{f.value || 'Not added'}</span>
            </div>
          ))}
        </div>
      </section>

      {perms['customers.delete'] && (
        <div className="pt-1">
          <DeleteCustomerButton id={id} name={customer.name} variant="full" redirectTo="/dashboard/customers" />
        </div>
      )}
    </div>
  )
}
