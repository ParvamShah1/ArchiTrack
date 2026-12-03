import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { getUserRole } from '@/app/actions/auth'
import { getPurchaseOrder, getPOCreditors } from '@/app/actions/purchase-orders'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import { resolveLetterhead } from '@/lib/utils'
import PODetail from './po-detail'

export default async function PurchaseOrderPage({ params }) {
  const [{ id }, tenant, role] = await Promise.all([params, getTenant(), getUserRole()])
  if (!isFeatureEnabled(tenant, 'purchase_orders') || !isFeatureEnabled(tenant, 'inventory')) redirect('/dashboard/purchases')
  if (role !== 'owner' && role !== 'manager') redirect('/dashboard/purchases')

  const [data, creditors] = await Promise.all([getPurchaseOrder(id), getPOCreditors()])
  if (data.error === 'Purchase order not found') notFound()

  const tab = data.po?.status === 'draft' ? 'drafts' : ['sent', 'partly_received'].includes(data.po?.status) ? 'sent' : 'done'

  // PDF header (no logo)
  const { businessName, address, phone, gstin } = resolveLetterhead(tenant)

  return (
    <div>
      <Link
        href={`/dashboard/purchases/orders?tab=${tab}`}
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
          bills={data.bills}
          receipts={data.receipts}
          creditors={creditors}
          businessName={tenant?.business_name || tenant?.name || 'Business'}
          letterhead={{ businessName, address, phone, gstin }}
        />
      )}
    </div>
  )
}
