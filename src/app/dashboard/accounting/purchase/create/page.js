import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { can, requirePermissionPage } from '@/lib/permission-guard'
import { getAccountingSuppliers, getPurchaseForBill, getUnbilledPurchases } from '@/app/actions/purchase-bills'
import { getAccountingProducts } from '@/app/actions/accounting-products'
import { getTenant } from '@/lib/tenant'
import { stateCodeFromGstin } from '@/lib/gst'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import BillForm from './bill-form'

export default async function CreatePurchaseBillPage({ searchParams }) {
  await requireModule(MODULES.ACCOUNTING)
  await requirePermissionPage('accounting.create', '/dashboard/accounting/purchase')

  const params = await searchParams
  // From "Make GST bill" on a purchase
  const purchase = params?.purchase ? await getPurchaseForBill(params.purchase) : null
  if (purchase?.purchase_bill) redirect(`/dashboard/accounting/purchase/${purchase.purchase_bill.id}`)
  const needsDetails = purchase && !purchase.creditor?.is_accounting

  const [suppliers, products, tenant, unbilled, canEditSupplier] = await Promise.all([
    getAccountingSuppliers(),
    getAccountingProducts(),
    getTenant(),
    purchase && !needsDetails ? getUnbilledPurchases(purchase.creditor_id) : null,
    can('creditors.edit'),
  ])
  const ownStateCode = stateCodeFromGstin(tenant?.gstin)

  return (
    <div>
      <div className="mb-8">
        <Link href={purchase ? `/dashboard/purchases/${purchase.id}` : '/dashboard/accounting/purchase'}
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4">
          <ArrowLeft size={20} /> {purchase ? 'Back to Purchase' : 'Back to GST bills'}
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">New GST Bill</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Enter it as printed on the supplier&apos;s bill</p>
      </div>

      {needsDetails ? (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 max-w-xl">
          <p className="font-semibold">{purchase.creditor?.name} is not set up for accounting</p>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            {canEditSupplier
              ? 'Tick “Use this supplier for Accounting (GST)” and add their GST details. You come back to this bill after saving.'
              : 'Ask the owner to add this supplier’s GST details in Creditors.'}
          </p>
          {canEditSupplier && (
            <Link href={`/dashboard/creditors?edit=${purchase.creditor_id}&purchase=${purchase.id}`}
              className="inline-block mt-4 px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors">
              Add supplier details
            </Link>
          )}
        </div>
      ) : (
        <>
          {!ownStateCode && (
            <p className="mb-6 p-4 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl text-sm text-amber-800 dark:text-amber-300">
              Your business GSTIN is missing or invalid. Add it in Settings before entering GST bills.
            </p>
          )}
          <BillForm
            suppliers={suppliers}
            products={products}
            ownStateCode={ownStateCode}
            startPurchase={purchase ? { id: purchase.id, creditor_id: purchase.creditor_id } : null}
            startPurchases={unbilled?.data || []}
          />
        </>
      )}
    </div>
  )
}
