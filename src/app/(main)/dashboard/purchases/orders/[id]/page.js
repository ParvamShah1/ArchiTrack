import { notFound, redirect } from 'next/navigation'
import ScreenHeader from '@/components/ui/screen-header'
import { can } from '@/lib/permission-guard'
import { getPurchaseOrder, getPOCreditors } from '@/app/actions/purchase-orders'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import { resolveLetterhead } from '@/lib/utils'
import PhoneSearch from '@/components/purchases/phone-search'
import PODetail from './po-detail'

export default async function PurchaseOrderPage({ params }) {
  const [{ id }, tenant, allowed] = await Promise.all([params, getTenant(), can('purchases.orders')])
  if (!isFeatureEnabled(tenant, 'purchase_orders') || !isFeatureEnabled(tenant, 'inventory')) redirect('/dashboard/purchases')
  if (!allowed) redirect('/dashboard/purchases')

  const [data, creditors] = await Promise.all([getPurchaseOrder(id), getPOCreditors()])
  if (data.error === 'Purchase order not found') notFound()

  const tab = data.po?.status === 'draft' ? 'drafts' : ['sent', 'partly_received'].includes(data.po?.status) ? 'sent' : 'done'

  // PDF header (no logo)
  const { businessName, address, phone, gstin } = resolveLetterhead(tenant)

  const back = `/dashboard/purchases/orders?tab=${tab}`

  return (
    <div>
      {data.error ? (
        <>
          <ScreenHeader back={back} backLabel="Back to purchase orders" title="Purchase order" />
          <p className="status-bad">{data.error}</p>
        </>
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
          back={back}
          search={<PhoneSearch />}
        />
      )}
    </div>
  )
}
