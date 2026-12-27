import ScreenHeader from '@/components/ui/screen-header'
import { notFound } from 'next/navigation'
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

  // Pre-fetch products for the currently selected creditor so the dropdown is populated immediately
  const initialProducts = purchase.creditor_id
    ? await getCreditorProducts(purchase.creditor_id)
    : []

  return (
    <div>
      <ScreenHeader
        back={`/dashboard/purchases/${id}`}
        backLabel="Back to the bill"
        title={purchase.purchase_number ? `Edit bill ${purchase.purchase_number}` : 'Edit bill'}
        sub={purchase.creditor?.name || undefined}
      />

      <EditPurchaseForm
        purchase={purchase}
        creditors={creditors}
        initialProducts={initialProducts}
        stockEnabled={stockEnabled}
      />
    </div>
  )
}
