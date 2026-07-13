import { getChallan } from '@/app/actions/challans'
import { getTenant } from '@/lib/tenant'
import Link from 'next/link'
import { ArrowLeft, Printer, Edit, StickyNote } from 'lucide-react'
import ChallanPrint from './challan-print'
import { notFound } from 'next/navigation'
import './print-styles.css'

export default async function ChallanViewPage({ params, searchParams }) {
  const { id } = await params
  const resolvedSearchParams = await searchParams
  const fromUrl = resolvedSearchParams?.from || '/dashboard/challans'
  const backLabel = fromUrl.includes('/payments') ? 'Back to Payments' : 'Back to Challans'

  const [challan, tenant] = await Promise.all([
    getChallan(id),
    getTenant(),
  ])

  if (!challan) {
    notFound()
  }

  return (
    <div>
      <div className="mb-8 print:hidden">
        <Link
          href={fromUrl}
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          {backLabel}
        </Link>

        <div className="flex justify-between items-start gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">
              Challan #{challan.challan_number}
            </h1>
            <p className="text-neutral-600 dark:text-neutral-400 mt-1">
              {challan.customer_name} • {new Date(challan.date).toLocaleDateString('en-IN')}
            </p>
          </div>

          <Link
            href={`/dashboard/challans/${id}/edit`}
            className="flex items-center gap-2 px-5 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors"
          >
            <Edit size={18} />
            Edit Challan
          </Link>
        </div>
      </div>

      {challan.notes && (
        <div className="mb-8 print:hidden bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-2">
            <StickyNote size={14} className="text-neutral-400 dark:text-neutral-500" />
            <h2 className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wide">Notes</h2>
          </div>
          <p className="text-sm text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap">{challan.notes}</p>
        </div>
      )}

      <ChallanPrint challan={challan} tenant={tenant} />
    </div>
  )
}
