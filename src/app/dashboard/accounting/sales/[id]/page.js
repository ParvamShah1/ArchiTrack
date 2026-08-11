import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { getSalesInvoice } from '@/app/actions/sales-invoices'
import { getTenant } from '@/lib/tenant'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import InvoicePrint from './invoice-print'

export default async function SalesInvoiceViewPage({ params }) {
  await requireModule(MODULES.ACCOUNTING)

  const { id } = await params
  const [invoice, tenant] = await Promise.all([getSalesInvoice(id), getTenant()])

  if (!invoice) notFound()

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
      </div>

      <InvoicePrint invoice={invoice} tenant={tenant} />
    </div>
  )
}
