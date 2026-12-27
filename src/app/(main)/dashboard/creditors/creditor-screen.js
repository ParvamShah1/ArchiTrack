import { notFound } from 'next/navigation'
import Link from 'next/link'
import { getCreditor, getCreditorProducts } from '@/app/actions/creditors'
import { getCreditorWithPaymentDetails, getCreditorPayments } from '@/app/actions/creditor-payments'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import { formatPhone } from '@/lib/utils'
import { getPermissions } from '@/lib/permission-guard'
import ScreenHeader from '@/components/ui/screen-header'
import PhoneSearch from '@/components/purchases/phone-search'
import { BTN_CELL, BTN_GRID, DUE, FactRow, Figure, rupees } from '@/components/purchases/ui'
import { DeleteCreditorButton, EditCreditorButton } from './creditor-manage'
import CreditorProducts from './[id]/creditor-products'
import CreditorEntries from './[id]/payments/creditor-entries'
import CreditorPaymentFilters from './[id]/payments/creditor-payment-filters'
import RecordCreditorPaymentButton from './[id]/payments/record-creditor-payment-button'

/**
 * One creditor: what is owed, paying, purchases, payments and the price list.
 * Used by the creditor's own screen, by /payments, and (`panel`) beside the
 * list on a computer. The money parts need the ledger permission.
 */
export default async function CreditorScreen({ id, searchParams = {}, basePath, panel = false }) {
  const perms = await getPermissions()
  const canLedger = perms['creditors.ledger']
  const filters = {
    filter: searchParams?.filter || 'all',
    year: searchParams?.year,
    startDate: searchParams?.startDate,
    endDate: searchParams?.endDate,
  }
  const [creditor, products, tenant, ledger, paid] = await Promise.all([
    getCreditor(id),
    getCreditorProducts(id),
    getTenant(),
    canLedger ? getCreditorWithPaymentDetails(id, filters) : null,
    canLedger ? getCreditorPayments(id, filters) : null,
  ])

  if (!creditor) {
    if (!panel) notFound()
    return <p className="muted">This creditor could not be opened.</p>
  }

  const canRecordPurchase = isFeatureEnabled(tenant, 'purchases') && perms['purchases.view'] && perms['purchases.create']
  const canEdit = perms['creditors.edit']
  const canPay = canLedger && !ledger.error && perms['creditors.payments']
  const phone = creditor.phone ? formatPhone(creditor.phone) : null

  const pending = ledger?.total_pending || 0
  const oweLabel = pending < 0 ? 'Advance paid' : 'You have to pay'
  const owed = rupees(Math.abs(pending))
  const due = pending > 0 ? DUE : ''
  const showLedger = canLedger && !ledger.error

  const pay = (className) => canPay && (
    <RecordCreditorPaymentButton creditorId={id} creditorName={creditor.name} totalPending={pending} className={className} />
  )
  const recordPurchase = canRecordPurchase && <Link href="/dashboard/purchases/create" className={BTN_CELL}>Record purchase</Link>
  const edit = canEdit && <EditCreditorButton creditor={creditor} />

  // Computer: name and buttons on one line. On its own screen the name is in the header.
  const buttons = (
    <div className="flex flex-wrap items-center gap-2.5">
      {edit}
      {recordPurchase}
      {pay('btn btn-primary min-h-[50px] max-md:min-h-[44px]')}
    </div>
  )

  return (
    <div className={panel ? '' : 'md:max-w-5xl'}>
      {panel ? (
        <div className="flex flex-wrap items-center justify-between gap-3.5 mb-[18px]">
          <div className="min-w-0">
            <h2 className="text-2xl max-md:text-[20px] font-semibold leading-tight break-words">
              <Link href={`/dashboard/creditors/${id}`} className="hover:underline underline-offset-4">{creditor.name}</Link>
            </h2>
            {phone && <p className="page-sub">{phone}</p>}
          </div>
          {buttons}
        </div>
      ) : (
        <ScreenHeader back="/dashboard/creditors" backLabel="Back to creditors" title={creditor.name} sub={phone || undefined}>
          <PhoneSearch />
          <div className="hidden md:block">{buttons}</div>
        </ScreenHeader>
      )}

      <div className="flex flex-col gap-4 md:gap-[18px]">
        {ledger?.error && <p className="status-bad">{ledger.error}</p>}

        {!panel && (
          <div className="flex flex-col gap-4 md:hidden">
            {showLedger && <Figure label={oweLabel} value={owed} due={pending > 0} />}
            {pay('btn btn-primary btn-lg !h-14 max-md:!h-[46px] w-full')}
            {(recordPurchase || edit) && <div className={BTN_GRID}>{recordPurchase}{edit}</div>}
          </div>
        )}

        {showLedger && (
          <div className="hidden md:grid grid-cols-3 gap-3.5">
            <Stat label={oweLabel} value={owed} className={due} />
            <Stat label="Purchased" value={rupees(ledger.total_purchased)} />
            <Stat label="Paid" value={rupees(ledger.total_paid)} />
          </div>
        )}

        {showLedger && <CreditorPaymentFilters basePath={basePath} />}

        <section className={`flex flex-col gap-2.5 ${showLedger ? 'md:hidden' : ''}`}>
          {showLedger && <h2 className="section-title">Account summary</h2>}
          <div className="list-card">
            {showLedger && (
              <>
                <FactRow label="Purchased" value={rupees(ledger.total_purchased)} />
                <FactRow label="Paid" value={rupees(ledger.total_paid)} />
                <FactRow label={pending < 0 ? 'Advance paid' : 'Pending today'} value={owed} className={due} />
              </>
            )}
            <FactRow label="GSTIN" value={creditor.gstin || 'Not added'} />
          </div>
        </section>

        {/* Phone: price list first, as the rate is what gets looked up */}
        <div className="flex flex-col gap-4 md:flex-col-reverse md:gap-[18px]">
          <CreditorProducts creditorId={id} creditorName={creditor.name} products={products} />
          {showLedger && (
            <CreditorEntries purchases={ledger.purchases} payments={paid?.data || []} canDelete={perms['creditors.payments_delete']} />
          )}
        </div>

        {showLedger && <p className="page-sub hidden md:block">GSTIN: {creditor.gstin || 'not added'}</p>}

        {perms['creditors.delete'] && <DeleteCreditorButton creditor={{ id, name: creditor.name }} />}
      </div>
    </div>
  )
}

function Stat({ label, value, className = '' }) {
  return (
    <div className="card px-5 py-4 flex flex-col gap-1">
      <span className="muted">{label}</span>
      <span className={`text-[27px] max-md:text-[20px] font-semibold leading-[1.15] tracking-tight tabular-nums break-words ${className}`}>{value}</span>
    </div>
  )
}
