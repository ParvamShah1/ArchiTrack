import { getCustomerWithPaymentDetails } from '@/app/actions/customers'
import { getPaymentsByCustomer } from '@/app/actions/payments'
import { getSitesByCustomer } from '@/app/actions/sites'
import { getSalespersons } from '@/app/actions/salespersons'
import { getPermissions } from '@/lib/permission-guard'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled, hasWholesaleFeature } from '@/lib/features'
import CombineChallans from './combine-challans'
import LedgerTabs from './ledger-tabs'
import { formatDate, formatPhone } from '@/lib/utils'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Phone, Pencil, Search } from 'lucide-react'
import { isPendingItemsEnabled } from '@/lib/pending-items'
import { getPendingCount } from '@/app/actions/pending-items'
import RecordPaymentButton from './record-payment-button'
import DownloadLedgerButton from './download-ledger-button'
import PaymentFilters from './payment-filters'
import PaymentHistory from './payment-history'
import ReturnsList from '@/components/returns/returns-list'
import DeleteCustomerButton from '../../delete-button'
import ScreenHeader from '@/components/ui/screen-header'
import { DocIcon, ReceiptIcon, RowLink } from '@/components/ui/hub'
import { customerPlace } from '@/lib/customer-address'
import { shortDate } from '../../../challans/challan-figures'
import { actionBtn, textBtn } from '../../action-styles'
import Figure, { dueText } from '../../figure'

const money = (n) => `₹${Math.abs(Number(n) || 0).toLocaleString('en-IN')}`
const siteName = (s) => [s.flat_number, s.address].filter(Boolean).join(', ')

// A titled list: heading over the card on a phone, inside it on a computer
const block = 'flex flex-col gap-2.5 md:card md:gap-1 md:px-5 md:pt-4 md:pb-2'
const blockTitle = 'section-title md:text-[17px] md:font-semibold md:text-neutral-950 dark:md:text-neutral-50'
const blockList = 'list-card md:border-0 md:p-0 md:rounded-none md:bg-transparent dark:md:bg-transparent'

function Fact({ label, note, value, tone = '' }) {
  return (
    <div className="flex items-center justify-between gap-4 min-h-[48px] max-md:min-h-[44px] py-1.5">
      <span className="min-w-0">
        <span className="muted">{label}</span>
        {note && <span className="row-sub block">{note}</span>}
      </span>
      <span className={`font-semibold tabular-nums text-right break-words min-w-0 ${tone}`}>{value}</span>
    </div>
  )
}

function Stat({ label, value, tone = '' }) {
  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      <span className="text-sm max-md:text-[13px] max-md:leading-[1.35] muted">{label}</span>
      <span className={`text-2xl max-md:text-[20px] font-semibold leading-[1.15] tabular-nums break-words ${tone}`}>{value}</span>
    </div>
  )
}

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

  const pendingTone = total_pending > 0 ? dueText : total_pending < 0 ? 'status-ok' : ''
  // With a period picked, paid and pending are that period's figures only
  const inPeriod = !!(period_start || period_end)
  const pendingLabel = `${total_pending < 0 ? 'Paid in advance' : 'Still to pay'}${inPeriod ? ', this period' : ''}`
  const canNewChallan = isFeatureEnabled(tenant, 'challans') && perms['challans.create']
  const canNewQuotation = isFeatureEnabled(tenant, 'quotations') && perms['quotations.create']

  // Phone: under the filters. Computer: in the side column.
  const summary = (
    <section className={block}>
      <h2 className={blockTitle}>Account summary</h2>
      <div className={blockList}>
        {opening_balance != null && (
          <Fact
            label="Carried forward"
            note={`From before ${formatDate(period_start)}${opening_balance > 0 ? ', pending' : opening_balance < 0 ? ', credit' : ''}`}
            value={money(opening_balance)}
            tone={opening_balance < 0 ? 'status-ok' : ''}
          />
        )}
        <Fact label={selectedSite ? 'Billed, this site' : 'Billed'} value={money(total_billed)} />
        <Fact label={selectedSite ? 'Goods returned, this site' : 'Goods returned'} value={money(total_returned)} />
        <Fact label="Paid" value={money(total_paid)} />
        <Fact label={`${total_pending < 0 ? 'Advance' : 'Pending'}${inPeriod ? ', this period' : ' today'}`} value={money(total_pending)} tone={pendingTone} />
      </div>
      {opening_balance != null && (
        <p className="text-[15px] max-md:text-[13px] muted">The downloaded ledger shows the carried forward amount as its opening balance.</p>
      )}
      {selectedSite && (
        <p className="text-[15px] max-md:text-[13px] muted">
          Billed, challans and payments are for site <span className="font-semibold">{siteName(selectedSite)}</span> (payments taken against this site or its challans).
          Paid and pending cover the whole account.
        </p>
      )}
    </section>
  )

  const place = customerPlace(customer)
  const phone = customer.phone ? formatPhone(customer.phone) : ''

  return (
    <div className="flex flex-col gap-4 md:gap-[18px]">
      <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-3">
        <div className="-mb-4 md:mb-0 min-w-0 md:[&>header]:mb-0 md:[&>header>a]:hidden">
          <ScreenHeader
            back="/dashboard/customers"
            backLabel="Back to customers"
            title={customer.name}
            sub={place ? <>{place}{phone && <span className="hidden md:inline">, {phone}</span>}</> : phone || undefined}
          >
            <Link href="/dashboard/search" prefetch={false} aria-label="Search everything" className="btn-icon md:hidden">
              <Search size={20} />
            </Link>
          </ScreenHeader>
        </div>

        <div className="md:hidden">
          <Figure label={pendingLabel} value={money(total_pending)} bad={total_pending > 0} />
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:justify-end md:gap-2.5">
          {perms['customers.payments'] && (
            <RecordPaymentButton
              customerId={id}
              customerName={customer.name}
              totalPending={total_pending}
              inPeriod={inPeriod}
              challans={challans}
              sites={sites}
              startOpen={resolvedSearchParams?.take === '1'}
            />
          )}
          <div className="grid grid-cols-2 gap-2.5 [&>:last-child:nth-child(odd)]:col-span-2 md:contents">
            {canNewChallan && (
              <Link href="/dashboard/challans/create" prefetch={false} className={`${actionBtn} md:order-1`}>
                <DocIcon size={18} strokeWidth={2} className="hidden md:block" />
                New challan
              </Link>
            )}
            {canNewQuotation && (
              <Link href="/dashboard/quotations/create" prefetch={false} className={`${actionBtn} md:hidden`}>
                New quotation
              </Link>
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
              sites={sites}
              tenant={tenant}
              openingBalance={opening_balance ?? null}
              periodStart={period_start ?? null}
              periodEnd={period_end ?? null}
            />
            {challans.length > 0 && (
              <CombineChallans challans={challans} customerName={customer.name} tenant={tenant} className={`${actionBtn} md:hidden`} />
            )}
            {customer.phone && (
              <a href={`tel:${customer.phone}`} className={`${actionBtn} md:hidden`}>
                Call
              </a>
            )}
            {perms['customers.edit'] && (
              <Link href={`/dashboard/customers/${id}/edit`} className={`${actionBtn} md:hidden`}>
                Edit
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Computer: the figures, with the smaller actions beside them */}
      <div className="hidden md:flex card flex-wrap items-center gap-x-12 gap-y-3.5 px-5 py-4">
        <Stat label={pendingLabel} value={money(total_pending)} tone={pendingTone} />
        <Stat label={selectedSite ? 'Billed, this site' : inPeriod ? 'Billed' : 'Total billed'} value={money(total_billed)} />
        <Stat label={inPeriod ? 'Paid' : 'Total paid'} value={money(total_paid)} />
        <div className="flex flex-wrap gap-0.5 ml-auto -mr-2.5">
          {canNewQuotation && (
            <Link href="/dashboard/quotations/create" prefetch={false} className={textBtn}>
              <ReceiptIcon size={17} strokeWidth={2} />
              New quotation
            </Link>
          )}
          {challans.length > 0 && (
            <CombineChallans challans={challans} customerName={customer.name} tenant={tenant} className={textBtn} />
          )}
          {customer.phone && (
            <a href={`tel:${customer.phone}`} className={textBtn}>
              <Phone size={17} />
              Call
            </a>
          )}
          {perms['customers.edit'] && (
            <Link href={`/dashboard/customers/${id}/edit`} className={textBtn}>
              <Pencil size={17} />
              Edit
            </Link>
          )}
        </div>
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
      <PaymentFilters customerId={id} sites={sites} inline />

      <div className="md:hidden">{summary}</div>

      <LedgerTabs
        customerId={id}
        customerName={customer.name}
        payments={payments}
        challans={challans}
        sites={showSites ? sites : null}
        siteNames={Object.fromEntries(sites.map(s => [s.id, siteName(s)]))}
        showSigned={tenant?.track_signed_challans === true}
        canDelete={perms['customers.payments_delete']}
        addSiteHref={perms['sites.create'] ? `/dashboard/sites/new?customer=${id}` : null}
      />

      <section className="flex flex-col gap-2.5 md:hidden">
        <h2 className="section-title">Challans</h2>
        {challans.length === 0 ? (
          <p className="muted">No challans for this customer.</p>
        ) : (
          <div className="list-card">
            {challans.map(c => (
              <Link
                key={c.id}
                prefetch={false}
                href={`/dashboard/challans/${c.id}?from=/dashboard/customers/${id}/payments`}
                className="row"
              >
                <span className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="row-title">#{c.challan_number}</span>
                  <span className="row-sub">{shortDate(c.date)}</span>
                </span>
                <span className="row-value shrink-0">{money(c.total_amount)}</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {returns.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <h2 className="section-title">Goods returned</h2>
          <div className="card px-4 py-1">
            <ReturnsList returns={returns} showChallan canDelete={perms['challans.returns_delete']} fromPath={`/dashboard/customers/${id}/payments`} />
          </div>
          <p className="text-[15px] max-md:text-[13px] muted">Taken off this customer&apos;s balance.</p>
        </section>
      )}

      <section className="flex flex-col gap-2.5 md:hidden">
        <h2 className="section-title">Payments</h2>
        <PaymentHistory payments={payments} customerName={customer.name} canDelete={perms['customers.payments_delete']} />
      </section>

      {showSites && (
        <section className="flex flex-col gap-2.5 md:hidden">
          <h2 className="section-title">Sites</h2>
          <div className="list-card">
            {sites.length === 0 && <p className="muted py-3.5">No sites for this customer.</p>}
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
            {perms['sites.create'] && (
              <Link href={`/dashboard/sites/new?customer=${id}`} className="row row-title hover:opacity-80">Add a site</Link>
            )}
          </div>
        </section>
      )}

      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start md:gap-[18px]">
        <div className="hidden md:block">{summary}</div>

        <section className={block}>
          <h2 className={blockTitle}>Contact</h2>
          <div className={blockList}>
            {facts.map(f => <Fact key={f.label} label={f.label} value={f.value || 'Not added'} />)}
          </div>
        </section>
      </div>

      {perms['customers.delete'] && (
        <DeleteCustomerButton id={id} name={customer.name} variant="full" redirectTo="/dashboard/customers" />
      )}
    </div>
  )
}
