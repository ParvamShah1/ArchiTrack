import { getChallan } from '@/app/actions/challans'
import { getPermissions } from '@/lib/permission-guard'
import { getTenant } from '@/lib/tenant'
import Link from 'next/link'
import { Edit, Undo2 } from 'lucide-react'
import ScreenHeader from '@/components/ui/screen-header'
import { SignedCopyRow, DeleteChallanButton } from './challan-manage'
import ReturnsList from '@/components/returns/returns-list'
import ChallanPrint from './challan-print'
import { notFound } from 'next/navigation'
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
  const canRecordReturn = perms['challans.returns']
  const returnedTotal = returns.reduce((s, r) => s + (Number(r.total_amount) || 0), 0)

  if (!challan) {
    notFound()
  }

  const money = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
  const advance = Number(challan.advance_paid) || 0
  const trackSigned = tenant?.track_signed_challans === true
  const shortDate = new Date(challan.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <div className="flex flex-col">
      <ScreenHeader
        back={fromUrl}
        backLabel={backLabel}
        title={`${challan.is_walkin ? 'Receipt' : 'Challan'} ${challan.challan_number}`}
        sub={`${challan.customer_name}, ${shortDate}`}
      />

      <div className="hero mb-4 print:hidden flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex flex-col gap-1.5">
          <span className="hero-label">Total</span>
          <span className="hero-value">{money(challan.total_amount)}</span>
        </div>
        {(advance > 0 || returnedTotal > 0) && (
          <dl className="flex flex-col gap-0.5 text-[15px] tabular-nums">
            {advance > 0 && (
              <>
                <div className="flex justify-between gap-6"><dt className="hero-label">Paid</dt><dd className="font-semibold">{money(advance)}</dd></div>
                <div className="flex justify-between gap-6"><dt className="hero-label">Still to pay</dt><dd className="font-semibold">{money(Math.max(0, (Number(challan.total_amount) || 0) - advance))}</dd></div>
              </>
            )}
            {returnedTotal > 0 && (
              <div className="flex justify-between gap-6"><dt className="hero-label">Returned</dt><dd className="font-semibold">{money(returnedTotal)}</dd></div>
            )}
          </dl>
        )}
      </div>

      <ChallanPrint
        challan={challan}
        tenant={tenant}
        actions={
          <>
            {perms['challans.edit'] && (
              <Link href={`/dashboard/challans/${id}/edit`} className="btn btn-secondary">
                <Edit size={18} />
                Edit
              </Link>
            )}
            {canRecordReturn && (
              <Link
                href={`/dashboard/challans/${id}/return${resolvedSearchParams?.from ? `?from=${encodeURIComponent(fromUrl)}` : ''}`}
                className="btn btn-secondary"
              >
                <Undo2 size={18} />
                Return goods
              </Link>
            )}
          </>
        }
      >
        <div className="print:hidden flex flex-col gap-5 mb-6">
          {trackSigned && (
            <div className="list-card">
              <SignedCopyRow challanId={challan.id} received={challan.signed_copy_received === true} canEdit={perms['challans.edit']} />
            </div>
          )}

          {returns.length > 0 && (
            <section className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="section-title">Goods returned</h2>
                <p className="text-[15px] font-semibold tabular-nums">{money(returnedTotal)} credited</p>
              </div>
              <div className="card px-4">
                <ReturnsList returns={returns} canDelete={perms['challans.returns_delete']} />
              </div>
            </section>
          )}

          {challan.notes && (
            <section className="flex flex-col gap-2.5">
              <h2 className="section-title">Notes</h2>
              <p className="card p-4 whitespace-pre-wrap">{challan.notes}</p>
            </section>
          )}
        </div>
      </ChallanPrint>

      {perms['challans.delete'] && (
        <div className="print:hidden flex flex-col">
          <DeleteChallanButton challanId={challan.id} number={challan.challan_number} backHref={fromUrl} />
        </div>
      )}
    </div>
  )
}
