import { getChallan } from '@/app/actions/challans'
import { getReturnCreditNotes } from '@/app/actions/credit-notes'
import { getChallanPending } from '@/app/actions/pending-items'
import { getPermissions } from '@/lib/permission-guard'
import { getTenant } from '@/lib/tenant'
import Link from 'next/link'
import { ArrowLeft, Printer, Edit, StickyNote, Undo2 } from 'lucide-react'
import DeliverPending from '@/components/deliver-pending'
import { deliveredQty, printedLines } from '@/lib/pending-items'
import { formatQty } from '@/lib/stock-levels'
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
  const lines = challan?.challan_items || []
  // Goods billed here and still to be delivered
  const pending = lines.some(l => Number(l.pending_quantity) > 0) ? await getChallanPending(id) : []
  // On an invoiced challan the money side of a return is its credit note
  const creditNotes = challan?.tax_invoice && returns.length ? await getReturnCreditNotes(returns.map(r => r.id)) : null
  const canRecordReturn = perms['challans.returns'] && (!pending.length || lines.some(l => deliveredQty(l) > 0))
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
            {challan.tax_invoice && (
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                On tax invoice{' '}
                {perms['accounting.view']
                  ? <Link href={`/dashboard/accounting/sales/${challan.tax_invoice.id}`} className="font-mono font-medium text-brand hover:underline">{challan.tax_invoice.invoice_number}</Link>
                  : <span className="font-mono font-medium">{challan.tax_invoice.invoice_number}</span>}
                , so it counts in accounting. To edit it, cancel that invoice first.
              </p>
            )}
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
            {perms['challans.edit'] && !challan.tax_invoice && (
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

      {pending.length > 0 && (
        <div className="mb-8 print:hidden bg-white dark:bg-neutral-900 border border-amber-300 dark:border-amber-500/40 rounded-2xl p-5">
          <h2 className="text-lg font-bold text-brand">Still to deliver</h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            {printedLines(lines).full
              ? 'Billed on this challan. The copy below shows what is delivered and what is pending.'
              : 'The copy below shows only what is delivered.'}
          </p>
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {pending.map(l => (
              <li key={l.id} className="flex flex-col sm:flex-row sm:items-center gap-3 py-3">
                <div className="flex-1 min-w-0">
                  <p className="font-medium break-words">{l.description}</p>
                  <p className="text-sm text-neutral-500 dark:text-neutral-400">
                    {formatQty(l.remaining)} of {formatQty(l.quantity)} pending ·{' '}
                    <span className={l.stock > 0 ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'}>
                      {l.stock > 0 ? `${formatQty(l.stock)} in stock` : 'Out of stock'}
                    </span>
                  </p>
                </div>
                {perms['challans.pending'] && <DeliverPending line={l} />}
              </li>
            ))}
          </ul>
        </div>
      )}

      {returns.length > 0 && (
        <div className="mb-8 print:hidden bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
            <h2 className="text-lg font-bold text-brand">Goods Returned</h2>
            <p className="text-sm font-semibold text-violet-600 dark:text-violet-400">
              ₹{returnedTotal.toLocaleString('en-IN')} {creditNotes ? 'returned' : 'credited'}
            </p>
          </div>
          <ReturnsList returns={returns} creditNotes={creditNotes} canDelete={perms['challans.returns_delete']} />
        </div>
      )}

      <ChallanPrint challan={challan} tenant={tenant} />
    </div>
  )
}
