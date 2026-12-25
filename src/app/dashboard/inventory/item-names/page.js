import { redirect } from 'next/navigation'
import ScreenHeader from '@/components/ui/screen-header'
import { can } from '@/lib/permission-guard'
import { getItemNameCompanies } from '@/app/actions/item-names'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import ItemNamesManager from './item-names-manager'

// Inventory → Item names (wholesale feature 'item_aliases'): the other names
// each stock item is billed under. Owner/manager only.
export default async function ItemNamesPage() {
  const [tenant, allowed] = await Promise.all([getTenant(), can('inventory.item_names')])
  if (!isFeatureEnabled(tenant, 'item_aliases')) redirect('/dashboard/inventory')
  if (!allowed) redirect('/dashboard/inventory')

  const companies = await getItemNameCompanies()

  return (
    <div>
      <ScreenHeader back="/dashboard/inventory" backLabel="Back to stock" title="Item names" />
      <p className="muted mb-4 max-w-2xl">
        Bill one stock item under other names. Stock stays on the real item. Names typed while billing
        are added here.
      </p>

      <ItemNamesManager companies={companies} />
    </div>
  )
}
