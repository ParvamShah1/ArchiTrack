import { redirect } from 'next/navigation'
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

  return <ItemNamesManager companies={companies} />
}
