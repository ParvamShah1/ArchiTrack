import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { getUserRole } from '@/app/actions/auth'
import { getItemNameCompanies } from '@/app/actions/item-names'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import ItemNamesManager from './item-names-manager'

// Inventory → Item names (wholesale feature 'item_aliases'): the other names
// each stock item is billed under. Owner/manager only.
export default async function ItemNamesPage() {
  const [tenant, role] = await Promise.all([getTenant(), getUserRole()])
  if (!isFeatureEnabled(tenant, 'item_aliases')) redirect('/dashboard/inventory')
  if (role !== 'owner' && role !== 'manager') redirect('/dashboard/inventory')

  const companies = await getItemNameCompanies()

  return (
    <div>
      <div className="mb-6">
        <Link
          href="/dashboard/inventory"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white mb-4 transition-colors"
        >
          <ArrowLeft size={20} /> Inventory
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Item names</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1 max-w-2xl">
          Other names each stock item is billed under. On challans and quotations the salesperson picks
          which name to print; stock always comes off the real item. Names typed while billing are added
          here automatically.
        </p>
      </div>

      <ItemNamesManager companies={companies} />
    </div>
  )
}
