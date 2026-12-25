import ScreenHeader from '@/components/ui/screen-header'
import { getCreditors } from '@/app/actions/creditors'
import { getPOReceivePrefill } from '@/app/actions/purchase-orders'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import CreatePurchaseForm from './create-purchase-form'
import { requirePermissionPage } from '@/lib/permission-guard'

// ?po=<id>: "Receive goods" from a purchase order — the bill starts with the
// supplier and every pending line (quantity pending, last rate paid).
export default async function CreatePurchasePage({ searchParams }) {
  await requirePermissionPage('purchases.create', '/dashboard/purchases')
  const [creditors, tenant, params] = await Promise.all([getCreditors(), getTenant(), searchParams])
  const stockEnabled = isFeatureEnabled(tenant, 'purchase_orders') && isFeatureEnabled(tenant, 'inventory')
  const prefill = stockEnabled && params?.po ? await getPOReceivePrefill(params.po) : null
  const fromPO = prefill && !prefill.error ? prefill : null

  return (
    <div>
      <ScreenHeader
        back={fromPO ? `/dashboard/purchases/orders/${fromPO.po.id}` : '/dashboard/purchases'}
        backLabel={fromPO ? `Back to ${fromPO.po.po_number}` : 'Back to purchase bills'}
        title={fromPO ? 'Receive goods' : 'Record purchase'}
        sub={fromPO ? `${fromPO.po.po_number}, ${fromPO.po.creditor_name}` : undefined}
      />
      <p className="muted mb-4 md:max-w-3xl">
        {fromPO
          ? "Change the quantities to what actually arrived, put 0 for what didn't come, and add rates now or later. Saving adds the stock."
          : stockEnabled
            ? 'Items added from stock go into your inventory when you save.'
            : 'Items bought from a creditor.'}
      </p>
      {prefill?.error && <p className="mb-4 status-bad">{prefill.error}</p>}

      <CreatePurchaseForm creditors={creditors} stockEnabled={stockEnabled} prefill={fromPO} />
    </div>
  )
}
