import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { getUserRole } from '@/app/actions/auth'
import { getSupplierSetup } from '@/app/actions/purchase-orders'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import SuppliersEditor from './suppliers-editor'

// Purchases → Purchase orders → Suppliers: who supplies each product type,
// with an optional different supplier for single companies.
export default async function SuppliersPage() {
  const [tenant, role] = await Promise.all([getTenant(), getUserRole()])
  if (!isFeatureEnabled(tenant, 'purchase_orders') || !isFeatureEnabled(tenant, 'inventory')) redirect('/dashboard/purchases')
  if (role !== 'owner' && role !== 'manager') redirect('/dashboard/purchases')

  const setup = await getSupplierSetup()

  return (
    <div>
      <Link
        href="/dashboard/purchases/orders"
        className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white mb-4 transition-colors"
      >
        <ArrowLeft size={20} /> Purchase orders
      </Link>
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Suppliers</h1>
      <p className="text-neutral-600 dark:text-neutral-400 mt-1 mb-6 max-w-2xl">
        Pick who supplies each product type. Low-stock items go into that supplier&apos;s PO, so all their items
        go out in one message. If one company comes from someone else, set it under the product type.
        If a single item comes from someone else, set it on that item in{' '}
        <Link href="/dashboard/inventory/setup" className="text-brand underline">Inventory → Set up items</Link>
        {' '}(it wins over the company and product type). Suppliers are your <Link href="/dashboard/creditors" className="text-brand underline">Creditors</Link>.
      </p>
      {setup.error ? (
        <p className="text-red-600 dark:text-red-400">{setup.error}</p>
      ) : (
        <SuppliersEditor productTypes={setup.productTypes} companies={setup.companies} creditors={setup.creditors} />
      )}
    </div>
  )
}
