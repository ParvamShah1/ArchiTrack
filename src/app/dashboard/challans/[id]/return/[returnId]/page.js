import { getChallan } from '@/app/actions/challans'
import { getTenant } from '@/lib/tenant'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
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
      <div className="mb-8 print:hidden">
        <Link
          href={challanHref}
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to Challan
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">
          Return {ret.return_number}
        </h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">
          {challan.customer_name} • Challan #{challan.challan_number}
        </p>
      </div>

      <ReturnPrint challan={challan} ret={ret} tenant={tenant} />
    </div>
  )
}
