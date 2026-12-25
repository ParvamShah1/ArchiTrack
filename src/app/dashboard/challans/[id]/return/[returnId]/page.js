import { getChallan } from '@/app/actions/challans'
import { getTenant } from '@/lib/tenant'
import ScreenHeader from '@/components/ui/screen-header'
import { notFound } from 'next/navigation'
import ReturnPrint from './return-print'
import '../../print-styles.css'

// Printable copy of one goods return, to get signed (like the challan itself).
export default async function ReturnNotePage({ params, searchParams }) {
  const { id, returnId } = await params
  const from = (await searchParams)?.from
  const challanHref = `/dashboard/challans/${id}${from ? `?from=${encodeURIComponent(from)}` : ''}`

  const [challan, tenant] = await Promise.all([getChallan(id, { withReturns: true }), getTenant()])
  const ret = (challan?.returns || []).find(r => r.id === returnId)
  if (!challan || !ret) notFound()

  return (
    <div>
      <ScreenHeader
        back={challanHref}
        backLabel="Back to challan"
        title={`Return ${ret.return_number}`}
        sub={`${challan.customer_name}, challan #${challan.challan_number}`}
      />

      <ReturnPrint challan={challan} ret={ret} tenant={tenant} />
    </div>
  )
}
