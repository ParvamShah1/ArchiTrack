import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { getUserRole } from '@/app/actions/auth'
import { getPurchaseOrder } from '@/app/actions/purchase-orders'
import { getWarehouses } from '@/app/actions/warehouses'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import PODetail from './po-detail'

export default async function PurchaseOrderPage({ params }) {
  const [{ id }, tenant, role] = await Promise.all([params, getTenant(), getUserRole()])
  if (!isFeatureEnabled(tenant, 'purchase_orders') || !isFeatureEnabled(tenant, 'inventory')) redirect('/dashboard/inventory')
  if (role !== 'owner' && role !== 'manager') redirect('/dashboard/inventory')

  const [data, warehouses] = await Promise.all([getPurchaseOrder(id), getWarehouses()])
  if (data.error === 'Purchase order not found') notFound()

  const tab = data.po?.status === 'draft' ? 'drafts' : ['sent', 'partly_received'].includes(data.po?.status) ? 'sent' : 'done'

  return (
    <div>
      <Link
        href={`/dashboard/inventory/purchase-orders?tab=${tab}`}
        className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white mb-4 transition-colors"
      >
        <ArrowLeft size={20} /> Purchase orders
      </Link>
      {data.error ? (
        <p className="text-red-600 dark:text-red-400">{data.error}</p>
      ) : (
        <PODetail
          key={`${data.po.updated_at}:${data.items.length}`}
          po={data.po}
          items={data.items}
          receipts={data.receipts}
          warehouses={warehouses.map(w => ({ id: w.id, name: w.name, isDefault: w.is_default }))}
          businessName={tenant?.business_name || tenant?.name || 'Business'}
        />
      )}
    </div>
  )
}
