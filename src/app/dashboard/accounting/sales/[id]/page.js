import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { getPermissions } from '@/lib/permission-guard'
import { getSalesInvoice } from '@/app/actions/sales-invoices'
import { getTenant } from '@/lib/tenant'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { formatDate } from '@/lib/utils'
import { ArrowLeft, Pencil } from 'lucide-react'
import InvoicePrint from './invoice-print'
import CancelInvoiceButton from './cancel-invoice-button'

export default async function SalesInvoiceViewPage({ params }) {
  await requireModule(MODULES.ACCOUNTING)

  const { id } = await params
  const [invoice, tenant, perms] = await Promise.all([getSalesInvoice(id), getTenant(), getPermissions()])

  if (!invoice) notFound()
  const cancelled = invoice.status === 'cancelled'

  return (
    <div>
      <div className="mb-6 print-hidden">
        <Link
          href="/dashboard/accounting/sales"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to Sales
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">
          Invoice {invoice.invoice_number}
        </h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">
          {invoice.buyer_firm_name || invoice.buyer_name}
          {invoice.is_igst ? ' · IGST' : ' · CGST + SGST'}
        </p>

        {cancelled ? (
          <div className="mt-4 p-4 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl text-sm text-red-700 dark:text-red-300">
            <p className="font-semibold">Cancelled on {formatDate(invoice.cancelled_at)}</p>
            {invoice.cancel_reason && <p className="mt-0.5">{invoice.cancel_reason}</p>}
          </div>
        ) : (perms['accounting.edit'] || perms['accounting.cancel']) && (
          <div className="mt-4 flex flex-wrap gap-3">
            {perms['accounting.edit'] && (
              <Link
                href={`/dashboard/accounting/sales/${invoice.id}/edit`}
                className="flex items-center gap-2 px-5 py-2.5 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
              >
                <Pencil size={18} /> Edit
              </Link>
            )}
            {perms['accounting.cancel'] && (
              <CancelInvoiceButton id={invoice.id} invoiceNumber={invoice.invoice_number} />
            )}
          </div>
        )}
      </div>

      <InvoicePrint invoice={invoice} tenant={tenant} />
    </div>
  )
}
