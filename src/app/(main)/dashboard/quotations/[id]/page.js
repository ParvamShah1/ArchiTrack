import { getQuotation } from '@/app/actions/quotations'
import { getTenant } from '@/lib/tenant'
import { getPermissions } from '@/lib/permission-guard'
import { isFeatureEnabled, isWalkinEnabled } from '@/lib/features'
import Link from 'next/link'
import { Search } from 'lucide-react'
import { notFound } from 'next/navigation'
import ScreenHeader from '@/components/ui/screen-header'
import Figure from '../../customers/figure'
import { actionBtn, mainBtn } from '../../customers/action-styles'
import { challanTotals, money, shortDate } from '../../challans/challan-figures'
import QuotationPrint from './quotation-print'
import ConvertQuotationButton from './convert-quotation-button'
import DeleteQuotationButton from './delete-quotation-button'
import './print-styles.css'

function SumRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-4 min-h-[48px] max-md:min-h-[44px] py-1.5">
      <span className="muted min-w-0 break-words whitespace-pre-line">{label}</span>
      <span className="tabular-nums font-semibold text-right shrink-0">{value}</span>
    </div>
  )
}

export default async function QuotationViewPage({ params }) {
  const { id } = await params
  const [quotation, tenant, perms] = await Promise.all([
    getQuotation(id),
    getTenant(),
    getPermissions(),
  ])

  if (!quotation) notFound()

  // Converting needs the Challans section, which the super admin can switch off
  const challansOn = isFeatureEnabled(tenant, 'challans')
  const converted = !!quotation.converted_to_challan_id
  const canConvert = challansOn && perms['challans.create']

  const items = quotation.quotation_items || []

  return (
    <div>
      <ScreenHeader
        back="/dashboard/quotations"
        title={`Quotation ${quotation.quotation_number}`}
        sub={`${quotation.customer_name}, ${shortDate(quotation.date)}${quotation.is_walkin ? ', walk-in' : ''}`}
      >
        <Link href="/dashboard/search" prefetch={false} aria-label="Search everything" className="btn-icon md:hidden">
          <Search size={20} />
        </Link>
      </ScreenHeader>

      <div className="mb-4 print:hidden">
        <Figure
          label="Total"
          value={money(quotation.total_amount)}
          aside={converted ? <span className="muted font-semibold">Converted</span> : <span className="status-warn">Draft</span>}
        />
      </div>

      {challansOn && converted && (
        <p className="mb-4 print:hidden">
          <Link href={`/dashboard/challans/${quotation.converted_to_challan_id}`} className="link">
            Open the challan made from this
          </Link>
        </p>
      )}

      <QuotationPrint
        quotation={quotation}
        tenant={tenant}
        actionsBefore={canConvert && (
          <ConvertQuotationButton quotationId={id} alreadyConverted={converted} className={mainBtn} />
        )}
        actionsAfter={(
          <>
            {perms['quotations.edit'] && (
              <Link href={`/dashboard/quotations/${id}/edit`} className={actionBtn}>
                Edit
              </Link>
            )}
            {canConvert && isWalkinEnabled(tenant) && (
              <ConvertQuotationButton quotationId={id} alreadyConverted={converted} walkin className={actionBtn} />
            )}
          </>
        )}
      >
        <div className="list-card mb-4 md:mb-5">
          {items.map(item => (
            <SumRow key={item.id} label={`${Number(item.quantity)} × ${item.description}`} value={money(item.amount)} />
          ))}
          {/* Same figures as the printed copy */}
          {challanTotals(quotation).map(t => <SumRow key={t.label} label={t.label} value={t.value} />)}
          <SumRow label="Total" value={money(quotation.total_amount)} />
        </div>
        {quotation.notes && (
          <p className="mb-5"><span className="muted">Notes: </span>{quotation.notes}</p>
        )}
      </QuotationPrint>

      {perms['quotations.delete'] && (
        <div className="mt-2 print:hidden">
          <DeleteQuotationButton quotationId={id} quotationNumber={quotation.quotation_number} />
        </div>
      )}
    </div>
  )
}
