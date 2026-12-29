import { getChallanForReturn } from '@/app/actions/returns'
import { can } from '@/lib/permission-guard'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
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

  const { challan, lines, taxInvoice } = context
  const canReturnAnything = lines.some(l => l.returnable > 0)

  return (
    <div>
      <div className="mb-8">
        <Link
          href={challanHref}
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to Challan
        </Link>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">
          Record Return — Challan #{challan.challan_number}
        </h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">
          {challan.customer_name} • {new Date(challan.date).toLocaleDateString('en-IN')}
        </p>
      </div>

      {taxInvoice && (
        <p className="mb-6 p-4 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-sm text-amber-800 dark:text-amber-300">
          This challan is on tax invoice {taxInvoice.invoice_number}. A return here puts the goods back in stock. To lower the invoice, make a credit note for it in Accounting, under Credit Notes.
        </p>
      )}

      {canReturnAnything ? (
        <ReturnForm
          invoiceNumber={taxInvoice?.invoice_number}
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
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 text-neutral-600 dark:text-neutral-400">
          Everything on this challan has already been returned.
        </div>
      )}
    </div>
  )
}
