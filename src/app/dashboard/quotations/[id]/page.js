import { getQuotation } from '@/app/actions/quotations'
import { getTenant } from '@/lib/tenant'
import { getPermissions } from '@/lib/permission-guard'
import { isFeatureEnabled, isWalkinEnabled } from '@/lib/features'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import ScreenHeader from '@/components/ui/screen-header'
import QuotationPrint from './quotation-print'
import ConvertQuotationButton from './convert-quotation-button'
import DeleteQuotationButton from './delete-quotation-button'
import './print-styles.css'

function money(n) {
  return '₹' + (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

function SumRow({ label, value, strong = false }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-2.5 ${strong ? 'text-[19px] font-semibold' : ''}`}>
      <span className={strong ? '' : 'muted'}>{label}</span>
      <span className="tabular-nums font-semibold text-right">{value}</span>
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

  const items = quotation.quotation_items || []
  const dateText = new Date(quotation.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

  // Same figures as the printed copy: the stored total is rounded to the rupee
  const transport = Number(quotation.transport_charges) || 0
  const labour = Number(quotation.labour_charges) || 0
  const lumpsumDiscount = Number(quotation.lumpsum_discount) || 0
  const rawTotal = (Number(quotation.subtotal) || 0) + transport + labour
    + (Number(quotation.cgst_amount) || 0) + (Number(quotation.sgst_amount) || 0) + (Number(quotation.igst_amount) || 0)
    - lumpsumDiscount
  const roundOff = (Number(quotation.total_amount) || 0) - rawTotal
  const chargeRows = (
    <>
      {transport > 0 && <SumRow label="Transport" value={money(transport)} />}
      {labour > 0 && <SumRow label="Labour" value={money(labour)} />}
    </>
  )

  return (
    <div>
      <ScreenHeader
        back="/dashboard/quotations"
        title={`Quotation ${quotation.quotation_number}`}
        sub={`${quotation.customer_name}, ${dateText}${quotation.is_walkin ? ', walk-in' : ''}`}
      />

      <div className="hero flex items-end justify-between gap-3 mb-4 print:hidden">
        <div className="flex flex-col gap-1.5">
          <span className="hero-label">Total</span>
          <span className="text-[15px] font-semibold">{converted ? 'Converted' : 'Draft'}</span>
        </div>
        <span className="hero-value">{money(quotation.total_amount)}</span>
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
        actionsBefore={challansOn && perms['challans.create'] && (
          <ConvertQuotationButton
            quotationId={id}
            alreadyConverted={converted}
            walkinEnabled={isWalkinEnabled(tenant)}
          />
        )}
        actionsAfter={perms['quotations.edit'] && (
          <Link href={`/dashboard/quotations/${id}/edit`} className="btn btn-secondary">
            Edit
          </Link>
        )}
      >
        <div className="list-card mb-5">
          {items.map(item => (
            <div key={item.id} className="flex items-baseline justify-between gap-3 py-3">
              <span className="min-w-0 break-words whitespace-pre-line">
                <span className="font-semibold tabular-nums">{Number(item.quantity)} ×</span> {item.description}
              </span>
              <span className="tabular-nums font-semibold shrink-0">{money(item.amount)}</span>
            </div>
          ))}
          <SumRow label="Subtotal" value={money(quotation.subtotal)} />
          {/* Transport and labour come before GST when the tax is charged on them too */}
          {quotation.tax_includes_charges && chargeRows}
          {quotation.cgst_percentage > 0 && <SumRow label={`CGST ${quotation.cgst_percentage}%`} value={money(quotation.cgst_amount)} />}
          {quotation.sgst_percentage > 0 && <SumRow label={`SGST ${quotation.sgst_percentage}%`} value={money(quotation.sgst_amount)} />}
          {quotation.igst_percentage > 0 && <SumRow label={`IGST ${quotation.igst_percentage}%`} value={money(quotation.igst_amount)} />}
          {!quotation.tax_includes_charges && chargeRows}
          {lumpsumDiscount > 0 && <SumRow label="Lumpsum discount" value={`− ${money(lumpsumDiscount)}`} />}
          {Math.abs(roundOff) >= 0.01 && (
            <SumRow label="Round off" value={`${roundOff >= 0 ? '+' : '−'} ₹${Math.abs(roundOff).toFixed(2)}`} />
          )}
          <SumRow label="Total" value={money(quotation.total_amount)} strong />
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
