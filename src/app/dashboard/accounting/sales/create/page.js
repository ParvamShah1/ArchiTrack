import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { requirePermissionPage } from '@/lib/permission-guard'
import { getAccountingCustomers } from '@/app/actions/sales-invoices'
import { getAccountingProducts } from '@/app/actions/accounting-products'
import { getBankAccounts } from '@/app/actions/bank-accounts'
import { getTenant } from '@/lib/tenant'
import { stateCodeFromGstin } from '@/lib/gst'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import CreateInvoiceForm from './create-invoice-form'

export default async function CreateSalesInvoicePage() {
  await requireModule(MODULES.ACCOUNTING)
  await requirePermissionPage('accounting.create', '/dashboard/accounting/sales')

  const [customers, products, banks, tenant] = await Promise.all([
    getAccountingCustomers(),
    getAccountingProducts(),
    getBankAccounts(),
    getTenant(),
  ])

  const sellerStateCode = stateCodeFromGstin(tenant?.gstin)

  return (
    <div>
      <div className="mb-8">
        <Link
          href="/dashboard/accounting/sales"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to Sales
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">New Tax Invoice</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">
          Invoice number is assigned automatically on save
        </p>
      </div>

      {!sellerStateCode && (
        <div className="mb-6 p-4 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl">
          <p className="text-sm text-amber-800 dark:text-amber-300">
            Your business GSTIN is missing or invalid. Add it in Settings. It gives your state,
            which decides CGST + SGST or IGST on every invoice.
          </p>
        </div>
      )}

      <CreateInvoiceForm
        customers={customers}
        products={products}
        banks={banks}
        sellerStateCode={sellerStateCode}
      />
    </div>
  )
}
