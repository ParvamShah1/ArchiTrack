import { getChallan } from '@/app/actions/challans'
import { getChallanPending } from '@/app/actions/pending-items'
import { getPermissions } from '@/lib/permission-guard'
import { getTenant } from '@/lib/tenant'
import Link from 'next/link'
import { isFeatureEnabled } from '@/lib/features'
import { resolveLetterhead } from '@/lib/utils'
import ScreenHeader from '@/components/ui/screen-header'
import { SearchButton } from '@/components/ui/hub'
import { SignedCopyRow, DeleteChallanButton } from './challan-manage'
import DeliverPending from '@/components/deliver-pending'
import { deliveredQty } from '@/lib/pending-items'
import { formatQty } from '@/lib/stock-levels'
import ReturnsList from '@/components/returns/returns-list'
import ChallanPrint from './challan-print'
import { notFound } from 'next/navigation'
import { challanPaid, challanTotals, money, shortDate } from '../challan-figures'
import { gridBtn } from '../styles'
import './print-styles.css'

export default async function ChallanViewPage({ params, searchParams }) {
  const { id } = await params
  const resolvedSearchParams = await searchParams
  const fromUrl = resolvedSearchParams?.from || '/dashboard/challans'
  const backLabel = fromUrl.includes('/payments') ? 'Back to Payments' : 'Back to Challans'

  const [challan, tenant, perms] = await Promise.all([
    getChallan(id, { withReturns: true }),
    getTenant(),
    getPermissions(),
  ])
  const returns = challan?.returns || []
  const items = challan?.challan_items || []
  // Goods billed here and still to be delivered
  const pending = items.some(l => Number(l.pending_quantity) > 0) ? await getChallanPending(id) : []
  const canRecordReturn = perms['challans.returns'] && (!pending.length || items.some(l => deliveredQty(l) > 0))
  const returnedTotal = returns.reduce((s, r) => s + (Number(r.total_amount) || 0), 0)

  if (!challan) {
    notFound()
  }

  const trackSigned = tenant?.track_signed_challans === true
  const ledgerHref = challan.customer_id && isFeatureEnabled(tenant, 'customers') && perms['customers.view'] && perms['customers.ledger']
    ? `/dashboard/customers/${challan.customer_id}/payments` : null

  const lines = [
    ...challan.challan_items.map(it => ({
      key: it.id, label: `${it.quantity} × ${it.description}`, value: it.amount ? money(it.amount) : '',
    })),
    ...challanTotals(challan),
    ...(returnedTotal > 0 ? [{ label: 'Returned', value: `− ${money(returnedTotal)}` }] : []),
    ...challanPaid(challan, returnedTotal),
  ]
  const details = [
    { label: 'Site', value: challan.site_address },
    { label: 'Phone', value: [challan.phone, challan.additional_phone].filter(Boolean).join(', ') },
    { label: 'Salesperson', value: challan.salesperson },
    { label: 'Printed under', value: resolveLetterhead(tenant, challan.letterhead).businessName },
  ].filter(d => d.value)

  return (
    <div className="flex flex-col">
      <ScreenHeader
        back={fromUrl}
        backLabel={backLabel}
        title={`${challan.is_walkin ? 'Receipt' : 'Challan'} ${challan.challan_number}`}
        sub={`${challan.customer_name}, ${shortDate(challan.date)}`}
      >
        <span className="contents md:hidden"><SearchButton /></span>
      </ScreenHeader>

      <ChallanPrint
        challan={challan}
        tenant={tenant}
        top={
          <div className="flex flex-col gap-1.5">
            <span className="muted">Total</span>
            <span className="text-[42px] max-md:text-[30px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{money(challan.total_amount)}</span>
          </div>
        }
        actions={
          <>
            {perms['challans.edit'] && (
              <Link href={`/dashboard/challans/${id}/edit`} className={gridBtn}>Edit</Link>
            )}
            {canRecordReturn && (
              <Link
                href={`/dashboard/challans/${id}/return${resolvedSearchParams?.from ? `?from=${encodeURIComponent(fromUrl)}` : ''}`}
                className={gridBtn}
              >
                Return goods
              </Link>
            )}
            {ledgerHref && perms['customers.payments'] && <Link href={ledgerHref} className={gridBtn}>Take payment</Link>}
            {ledgerHref && <Link href={ledgerHref} className={gridBtn}>Customer</Link>}
          </>
        }
        footer={perms['challans.delete'] && (
          <DeleteChallanButton challanId={challan.id} number={challan.challan_number} backHref={fromUrl} />
        )}
      >
        {trackSigned && (
          <SignedCopyRow challanId={challan.id} received={challan.signed_copy_received === true} canEdit={perms['challans.edit']} />
        )}

        <FactCard rows={lines} />

        {pending.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <div>
              <h2 className="section-title">Still to deliver</h2>
              <p className="text-[15px] max-md:text-[13px] muted">Already billed on this challan. The printed copy shows what is delivered and what is pending.</p>
            </div>
            <ul className="list-card">
              {pending.map(l => (
                <li key={l.id} className="row">
                  <div className="flex-1 min-w-0 flex flex-col gap-px">
                    <p className="row-title">{l.description}</p>
                    <p className="row-sub tabular-nums">{formatQty(l.remaining)} of {formatQty(l.quantity)} pending</p>
                    <p className={`text-[15px] max-md:text-[13px] tabular-nums ${l.stock > 0 ? 'status-ok' : 'status-bad'}`}>
                      {l.stock > 0 ? `${formatQty(l.stock)} in stock` : 'Out of stock'}
                    </p>
                  </div>
                  {perms['challans.pending'] && <DeliverPending line={l} />}
                </li>
              ))}
            </ul>
          </section>
        )}

        {returns.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="section-title">Goods returned</h2>
              <p className="text-[15px] max-md:text-[13px] font-semibold tabular-nums">{money(returnedTotal)} credited</p>
            </div>
            <div className="card px-4">
              <ReturnsList returns={returns} canDelete={perms['challans.returns_delete']} />
            </div>
          </section>
        )}

        <section className="flex flex-col gap-2.5">
          <h2 className="section-title">Details</h2>
          <FactCard rows={details} />
        </section>

        {challan.notes && (
          <section className="flex flex-col gap-2.5">
            <h2 className="section-title">Notes</h2>
            <p className="card p-4 whitespace-pre-wrap">{challan.notes}</p>
          </section>
        )}
      </ChallanPrint>
    </div>
  )
}

function FactCard({ rows }) {
  return (
    <dl className="list-card">
      {rows.map(r => (
        <div key={r.key || r.label} className="flex items-center justify-between gap-4 min-h-[48px] max-md:min-h-[44px] py-1.5">
          <dt className="muted min-w-0 break-words whitespace-pre-line">{r.label}</dt>
          <dd className={`shrink-0 max-w-[60%] text-right break-words font-semibold tabular-nums ${r.bad ? 'status-bad' : ''}`}>{r.value}</dd>
        </div>
      ))}
    </dl>
  )
}
