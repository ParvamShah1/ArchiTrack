import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { getQuotation } from '@/app/actions/quotations'
import { isFeatureEnabled, isWalkinEnabled } from '@/lib/features'
import { rateUnitSuffix } from '@/lib/units'
import { challanTotals, money, shortDate } from '../challans/challan-figures'
import { softBtn } from '../challans/styles'
import ConvertQuotationButton from './[id]/convert-quotation-button'
import DeleteQuotationButton from './[id]/delete-quotation-button'

const small = `${softBtn} h-11 px-3`

/** The picked quotation beside the list (computer only). Print, PDF and share are on its own page. */
export default async function QuotationPanel({ id, perms, tenant }) {
  const quotation = await getQuotation(id)
  if (!quotation) return null
  const href = `/dashboard/quotations/${id}`
  const converted = !!quotation.converted_to_challan_id
  const challansOn = isFeatureEnabled(tenant, 'challans')
  const canConvert = challansOn && perms['challans.create'] && !converted
  const facts = [...challanTotals(quotation), { label: 'Total', value: money(quotation.total_amount) }]

  return (
    <section className="card px-5 pt-4 pb-3 flex flex-col" aria-label={`Quotation ${quotation.quotation_number}`}>
      <h2 className="text-[17px] max-md:text-[15px] font-semibold">Quotation {quotation.quotation_number}</h2>
      <p className="mt-2 row-sub">
        {quotation.customer_name}, {shortDate(quotation.date)}{quotation.is_walkin ? ', walk-in' : ''}
      </p>

      <div className="mt-3.5 flex flex-col gap-2.5">
        {canConvert && (
          <ConvertQuotationButton quotationId={id} alreadyConverted={false} className="btn btn-primary h-[50px] max-md:h-[44px] text-[17px] max-md:text-[15px]" />
        )}
        {converted && challansOn && (
          <Link prefetch={false} href={`/dashboard/challans/${quotation.converted_to_challan_id}`} className="btn btn-primary h-[50px] max-md:h-[44px] text-[17px] max-md:text-[15px]">
            <ArrowRight size={20} />
            Open the challan
          </Link>
        )}
        <div className="mb-1.5 flex flex-wrap gap-2.5 [&>*]:flex-1">
          <Link prefetch={false} href={href} className={small}>Open, print or PDF</Link>
          {perms['quotations.edit'] && <Link prefetch={false} href={`${href}/edit`} className={small}>Edit</Link>}
          {canConvert && isWalkinEnabled(tenant) && (
            <ConvertQuotationButton quotationId={id} alreadyConverted={false} walkin className={small} />
          )}
          {perms['quotations.delete'] && (
            <DeleteQuotationButton quotationId={id} quotationNumber={quotation.quotation_number} label="Delete" className="!h-11 !text-base max-md:!text-[14px] max-md:leading-[1.35] px-3" />
          )}
        </div>
      </div>

      <ul className="divide-y divide-neutral-100 dark:divide-neutral-800 border-b border-neutral-100 dark:border-neutral-800">
        {(quotation.quotation_items || []).map(item => (
          <li key={item.id} className="flex items-center gap-3.5 min-h-[60px] max-md:min-h-[54px] py-2">
            <span className="flex-1 min-w-0 flex flex-col gap-px">
              <span className="row-title whitespace-pre-line">{item.description}</span>
              <span className="row-sub tabular-nums">
                {Number(item.quantity)}{Number(item.rate) ? ` × ${money(item.rate)}${rateUnitSuffix(item.rate_unit)}` : ''}
              </span>
            </span>
            <span className="row-value shrink-0">{money(item.amount)}</span>
          </li>
        ))}
      </ul>
      <dl className="divide-y divide-neutral-100 dark:divide-neutral-800">
        {facts.map(f => (
          <div key={f.label} className="flex items-center justify-between gap-3 min-h-[44px]">
            <dt className="muted">{f.label}</dt>
            <dd className="row-value">{f.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
