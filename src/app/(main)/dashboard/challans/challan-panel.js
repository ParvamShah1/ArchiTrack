import Link from 'next/link'
import { getChallan } from '@/app/actions/challans'
import { rateUnitSuffix } from '@/lib/units'
import { deliveredQty } from '@/lib/pending-items'
import { DeleteChallanButton } from './[id]/challan-manage'
import { challanPaid, challanTotals, money, shortDate } from './challan-figures'
import { softBtn } from './styles'

const small = `${softBtn} h-11 px-3 text-[17px] max-md:text-[15px]`

export function PanelLoading() {
  return <div className="card h-[560px] animate-pulse" role="status" aria-label="Loading challan" />
}

/** The picked challan beside the list (computer only). Print, PDF and share are on its own page. */
export default async function ChallanPanel({ id, perms, trackSigned, listHref }) {
  const challan = await getChallan(id)
  if (!challan) return null
  const href = `/dashboard/challans/${id}`
  const facts = [
    ...challanTotals(challan),
    { label: 'Total', value: money(challan.total_amount) },
    ...challanPaid(challan),
  ]

  return (
    <section className="card px-5 pt-4 pb-3 flex flex-col" aria-label={`Challan ${challan.challan_number}`}>
      <h2 className="text-[17px] max-md:text-[15px] font-semibold">{challan.is_walkin ? 'Receipt' : 'Challan'} {challan.challan_number}</h2>
      <p className="mt-2 row-sub">{challan.customer_name}, {shortDate(challan.date)}</p>

      <Link prefetch={false} href={href} className="btn btn-primary h-[50px] max-md:h-[44px] text-[17px] max-md:text-[15px] mt-3.5">Open, print or PDF</Link>
      <div className="mt-2.5 mb-1.5 flex flex-wrap gap-2.5 [&>*]:flex-1">
        {perms['challans.edit'] && <Link prefetch={false} href={`${href}/edit`} className={small}>Edit</Link>}
        {perms['challans.returns'] && challan.challan_items.some(i => deliveredQty(i) > 0) && <Link prefetch={false} href={`${href}/return`} className={small}>Return</Link>}
        {perms['challans.delete'] && (
          <DeleteChallanButton challanId={id} number={challan.challan_number} backHref={listHref} label="Delete" className="h-11 px-3" />
        )}
      </div>

      <ul className="divide-y divide-neutral-100 dark:divide-neutral-800 border-b border-neutral-100 dark:border-neutral-800">
        {challan.challan_items.map(item => (
          <li key={item.id} className="flex items-center gap-3.5 min-h-[60px] max-md:min-h-[54px] py-2">
            <span className="flex-1 min-w-0 flex flex-col gap-px">
              <span className="row-title whitespace-pre-line">{item.description}</span>
              <span className="row-sub tabular-nums">
                {item.quantity}{item.rate ? ` × ${money(item.rate)}${rateUnitSuffix(item.rate_unit)}` : ''}
              </span>
            </span>
            {item.amount ? <span className="row-value shrink-0">{money(item.amount)}</span> : null}
          </li>
        ))}
      </ul>
      <dl className="divide-y divide-neutral-100 dark:divide-neutral-800">
        {facts.map(f => (
          <div key={f.label} className="flex items-center justify-between gap-3 min-h-[39px]">
            <dt className="muted">{f.label}</dt>
            <dd className={`row-value ${f.bad ? 'status-bad' : ''}`}>{f.value}</dd>
          </div>
        ))}
        {trackSigned && (
          <div className="flex items-center justify-between gap-3 min-h-[39px]">
            <dt className="muted">Signed copy</dt>
            <dd className={`text-[17px] max-md:text-[15px] font-semibold ${challan.signed_copy_received ? '' : 'status-warn'}`}>
              {challan.signed_copy_received ? 'Received' : 'Not received yet'}
            </dd>
          </div>
        )}
      </dl>
    </section>
  )
}
