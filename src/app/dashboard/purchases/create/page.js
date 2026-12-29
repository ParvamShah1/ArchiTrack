import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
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
      <div className="mb-8">
        <Link
          href={fromPO ? `/dashboard/purchases/orders/${fromPO.po.id}` : '/dashboard/purchases'}
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          {fromPO ? `Back to ${fromPO.po.po_number}` : 'Back to Purchases'}
        </Link>
        <h1 className="text-3xl font-bold tracking-tight text-brand">
          {fromPO ? `Receive goods · ${fromPO.po.po_number}` : 'Record Purchase'}
        </h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">
          {fromPO
            ? `From ${fromPO.po.creditor_name}. Change the quantities to what actually arrived, remove what didn't come, and add rates now or later. Saving adds the stock.`
            : stockEnabled
              ? 'Log items bought from a creditor. Items added from stock go into your inventory when you save.'
              : 'Log items bought from a creditor'}
        </p>
        {prefill?.error && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{prefill.error}</p>}
      </div>

      <CreatePurchaseForm creditors={creditors} stockEnabled={stockEnabled} prefill={fromPO} />
    </div>
  )
}
