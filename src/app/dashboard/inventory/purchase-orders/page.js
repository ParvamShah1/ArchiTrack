import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { getUserRole } from '@/app/actions/auth'
import { autoFillPurchaseOrders, getPurchaseOrders, getPOCompanies } from '@/app/actions/purchase-orders'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import POList from './po-list'

// Inventory → Purchase orders (wholesale feature 'purchase_orders'). Owner/manager only.
export default async function PurchaseOrdersPage({ searchParams }) {
  const [tenant, role, params] = await Promise.all([getTenant(), getUserRole(), searchParams])
  if (!isFeatureEnabled(tenant, 'purchase_orders') || !isFeatureEnabled(tenant, 'inventory')) redirect('/dashboard/inventory')
  if (role !== 'owner' && role !== 'manager') redirect('/dashboard/inventory')

  const tab = ['drafts', 'sent', 'done'].includes(params?.tab) ? params.tab : 'drafts'
  await autoFillPurchaseOrders()
  const [{ orders, counts, error }, companies] = await Promise.all([getPurchaseOrders(tab), getPOCompanies()])

  return (
    <div>
      <div className="mb-6">
        <Link
          href="/dashboard/inventory"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white mb-4 transition-colors"
        >
          <ArrowLeft size={20} /> Inventory
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Purchase orders</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1 max-w-2xl">
          Orders to factories. Tick the items, set the quantities and send it on WhatsApp to the factory&apos;s group.
          When goods arrive, receive them here and they go straight into stock.
        </p>
      </div>

      {error && <p className="mb-4 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <POList
        tab={tab}
        orders={orders}
        counts={counts}
        companies={companies}
        isOwner={role === 'owner'}
        autoCreate={tenant?.po_auto_create === true}
        stockAlertsOn={isFeatureEnabled(tenant, 'stock_alerts')}
      />
    </div>
  )
}
