import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { notFound, redirect } from 'next/navigation'
import { getPurchase } from '@/app/actions/purchases'
import { getCreditors, getCreditorProducts } from '@/app/actions/creditors'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import EditPurchaseForm from './edit-purchase-form'
import { requirePermissionPage } from '@/lib/permission-guard'

export default async function EditPurchasePage({ params }) {
  const { id } = await params
  await requirePermissionPage('purchases.edit', `/dashboard/purchases/${id}`)
  const [purchase, creditors, tenant] = await Promise.all([
    getPurchase(id),
    getCreditors(),
    getTenant(),
  ])
  const stockEnabled = isFeatureEnabled(tenant, 'purchase_orders') && isFeatureEnabled(tenant, 'inventory')

  if (!purchase) notFound()
  if (purchase.purchase_bill || purchase.returns.length) redirect(`/dashboard/purchases/${id}`)

  // Pre-fetch products for the currently selected creditor so the dropdown is populated immediately
  const initialProducts = purchase.creditor_id
    ? await getCreditorProducts(purchase.creditor_id)
    : []

  return (
    <div>
      <div className="mb-8">
        <Link
          href={`/dashboard/purchases/${id}`}
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to Purchase
        </Link>

        <h1 className="text-3xl font-bold tracking-tight text-brand">
          {purchase.purchase_number ? `Edit Purchase #${purchase.purchase_number}` : 'Edit Purchase'}
        </h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Modify items, rates and totals</p>
      </div>

      <EditPurchaseForm
        purchase={purchase}
        creditors={creditors}
        initialProducts={initialProducts}
        stockEnabled={stockEnabled}
      />
    </div>
  )
}
