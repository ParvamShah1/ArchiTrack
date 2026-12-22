import { getChallan } from '@/app/actions/challans'
import { getReturnsForChallan } from '@/app/actions/returns'
import { getPermissions } from '@/lib/permission-guard'
import { getTenant } from '@/lib/tenant'
import Link from 'next/link'
import { ArrowLeft, Printer, Edit, StickyNote, Undo2 } from 'lucide-react'
import ReturnsList from '@/components/returns/returns-list'
import ChallanPrint from './challan-print'
import { notFound } from 'next/navigation'
import './print-styles.css'

export default async function ChallanViewPage({ params, searchParams }) {
  const { id } = await params
  const resolvedSearchParams = await searchParams
  const fromUrl = resolvedSearchParams?.from || '/dashboard/challans'
  const backLabel = fromUrl.includes('/payments') ? 'Back to Payments' : 'Back to Challans'

  const [challan, tenant, returns, perms] = await Promise.all([
    getChallan(id),
    getTenant(),
    getReturnsForChallan(id),
    getPermissions(),
  ])
  const canRecordReturn = perms['challans.returns']
  const returnedTotal = returns.reduce((s, r) => s + (Number(r.total_amount) || 0), 0)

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

          <div className="flex flex-wrap gap-2">
            {canRecordReturn && (
              <Link
                href={`/dashboard/challans/${id}/return${resolvedSearchParams?.from ? `?from=${encodeURIComponent(fromUrl)}` : ''}`}
                className="flex items-center gap-2 px-5 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors"
              >
                <Undo2 size={18} />
                Record Return
              </Link>
            )}
            {perms['challans.edit'] && (
            <Link
              href={`/dashboard/challans/${id}/edit`}
              className="flex items-center gap-2 px-5 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors"
            >
              <Edit size={18} />
              Edit Challan
            </Link>
            )}
          </div>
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

      {returns.length > 0 && (
        <div className="mb-8 print:hidden bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
            <h2 className="text-lg font-bold text-brand">Goods Returned</h2>
            <p className="text-sm font-semibold text-violet-600 dark:text-violet-400">
              ₹{returnedTotal.toLocaleString('en-IN')} credited
            </p>
          </div>
          <ReturnsList returns={returns} canDelete={perms['challans.returns_delete']} />
        </div>
      )}

      <ChallanPrint challan={challan} tenant={tenant} />
    </div>
  )
}
