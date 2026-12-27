import Link from 'next/link'
import { redirect } from 'next/navigation'
import ScreenHeader from '@/components/ui/screen-header'
import { can } from '@/lib/permission-guard'
import { getSupplierSetup } from '@/app/actions/purchase-orders'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import PhoneSearch from '@/components/purchases/phone-search'
import SuppliersEditor from './suppliers-editor'

// Purchases → Purchase orders → Suppliers: who supplies each product type,
// with an optional different supplier for single companies.
export default async function SuppliersPage() {
  const [tenant, allowed] = await Promise.all([getTenant(), can('purchases.orders')])
  if (!isFeatureEnabled(tenant, 'purchase_orders') || !isFeatureEnabled(tenant, 'inventory')) redirect('/dashboard/purchases')
  if (!allowed) redirect('/dashboard/purchases')

  const setup = await getSupplierSetup()

  return (
    <div className="md:max-w-3xl">
      <ScreenHeader back="/dashboard/purchases/orders" backLabel="Back to purchase orders" title="Suppliers">
        <PhoneSearch />
      </ScreenHeader>
      <p className="muted mb-4">
        Choose who supplies each product type, or a single company under it. Low items then go into the right order.
      </p>
      {setup.error ? (
        <p className="status-bad">{setup.error}</p>
      ) : (
        <SuppliersEditor productTypes={setup.productTypes} companies={setup.companies} creditors={setup.creditors} />
      )}
      <p className="muted mt-4">
        If one item comes from someone else, set it on that item in{' '}
        <Link href="/dashboard/inventory/setup" className="link">Set up items</Link>; it wins over the company and product type.
        Suppliers are your <Link href="/dashboard/creditors" className="link">Creditors</Link>.
      </p>
    </div>
  )
}
