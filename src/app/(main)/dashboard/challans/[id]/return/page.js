import { getChallanForReturn } from '@/app/actions/returns'
import { can } from '@/lib/permission-guard'
import ScreenHeader from '@/components/ui/screen-header'
import { notFound, redirect } from 'next/navigation'
import ReturnForm from './return-form'

export default async function ChallanReturnPage({ params, searchParams }) {
  const { id } = await params
  const resolvedSearchParams = await searchParams
  const from = resolvedSearchParams?.from
  const challanHref = `/dashboard/challans/${id}${from ? `?from=${encodeURIComponent(from)}` : ''}`

  const [context, allowed] = await Promise.all([getChallanForReturn(id), can('challans.returns')])
  if (!context) notFound()
  if (!allowed) redirect(challanHref)

  const { challan, lines } = context
  const canReturnAnything = lines.some(l => l.returnable > 0)

  return (
    <div>
      <ScreenHeader
        back={challanHref}
        backLabel="Back to challan"
        title="Return goods"
        sub={`#${challan.challan_number}, ${challan.customer_name}`}
      />

      {canReturnAnything ? (
        <ReturnForm
          challan={{
            id: challan.id,
            date: challan.date,
            customer_id: challan.customer_id,
            is_walkin: challan.is_walkin,
            subtotal: challan.subtotal,
            transport_charges: challan.transport_charges,
            labour_charges: challan.labour_charges,
            cgst_percentage: challan.cgst_percentage,
            sgst_percentage: challan.sgst_percentage,
            igst_percentage: challan.igst_percentage,
            cgst_amount: challan.cgst_amount,
            sgst_amount: challan.sgst_amount,
            igst_amount: challan.igst_amount,
            lumpsum_discount: challan.lumpsum_discount,
          }}
          lines={lines}
          backHref={challanHref}
        />
      ) : (
        <p className="muted py-8 text-center">Everything on this challan has already been returned.</p>
      )}
    </div>
  )
}
