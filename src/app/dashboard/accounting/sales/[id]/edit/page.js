import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { requirePermissionPage } from '@/lib/permission-guard'
import { getAccountingCustomers, getSalesInvoice } from '@/app/actions/sales-invoices'
import { getAccountingProducts } from '@/app/actions/accounting-products'
import { getBankAccounts } from '@/app/actions/bank-accounts'
import { getTenant } from '@/lib/tenant'
import { stateCodeFromGstin } from '@/lib/gst'
import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import CreateInvoiceForm from '../../create/create-invoice-form'

export default async function EditSalesInvoicePage({ params }) {
  const { id } = await params
  await requireModule(MODULES.ACCOUNTING)
  await requirePermissionPage('accounting.edit', `/dashboard/accounting/sales/${id}`)

  const [invoice, customers, products, banks, tenant] = await Promise.all([
    getSalesInvoice(id),
    getAccountingCustomers(),
    getAccountingProducts(),
    getBankAccounts(),
    getTenant(),
  ])
  if (!invoice) notFound()
  if (invoice.status === 'cancelled') redirect(`/dashboard/accounting/sales/${id}`)

  return (
    <div>
      <div className="mb-8">
        <Link
          href={`/dashboard/accounting/sales/${id}`}
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to invoice
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">
          Edit Invoice {invoice.invoice_number}
        </h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">The invoice number stays the same</p>
      </div>

      <CreateInvoiceForm
        customers={customers}
        products={products}
        banks={banks}
        sellerStateCode={stateCodeFromGstin(tenant?.gstin)}
        invoice={invoice}
      />
    </div>
  )
}
