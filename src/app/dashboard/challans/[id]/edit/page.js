import { getChallan } from '@/app/actions/challans'
import { getInventory } from '@/app/actions/inventory'
import { getCustomers } from '@/app/actions/customers'
import { getLetterheads } from '@/app/actions/letterheads'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled, isWalkinEnabled } from '@/lib/features'
import { getSalespersons } from '@/app/actions/salespersons'
import { getPermissions } from '@/lib/permission-guard'
import { getSitesByCustomer } from '@/app/actions/sites'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import EditChallanForm from './edit-challan-form'
import { notFound, redirect } from 'next/navigation'
import { isPendingItemsEnabled } from '@/lib/pending-items'

export default async function EditChallanPage({ params }) {
  const { id } = await params
  const [challan, inventory, customers, letterheads, tenant, perms] = await Promise.all([
    getChallan(id),
    getInventory(),
    getCustomers(),
    getLetterheads(),
    getTenant(),
    getPermissions(),
  ])
  if (!perms['challans.edit']) redirect(`/dashboard/challans/${id}`)
  const salespersonsOn = isFeatureEnabled(tenant, 'salespersons')
  const salespersons = salespersonsOn ? await getSalespersons() : []

  if (!challan) {
    notFound()
  }
  if (challan.tax_invoice) redirect(`/dashboard/challans/${id}`)

  // Sites depend on the challan's customer_id, which we only know after the challan loads —
  // can't be lifted into the Promise.all above
  const sites = challan.customer_id
    ? await getSitesByCustomer(challan.customer_id)
    : []

  // For inventory dropdown, show items with stock > 0 PLUS items already in this challan
  // (since their stock was already deducted, we need to account for that)
  const challanInventoryIds = challan.challan_items
    .filter(item => item.inventory_id)
    .map(item => item.inventory_id)

  // Pending items: everything can be picked; out-of-stock items come last.
  // A challan with pending goods keeps them if the feature was switched off.
  const pendingOn = isPendingItemsEnabled(tenant)
  const pendingEnabled = pendingOn || challan.challan_items.some(i => Number(i.pending_quantity) > 0)

  const inStockOrHere = (item) => item.quantity > 0 || challanInventoryIds.includes(item.id)
  const availableInventory = inventory.filter(inStockOrHere)
  if (pendingOn) availableInventory.push(...inventory.filter(item => !inStockOrHere(item)))

  return (
    <div>
      <div className="mb-8">
        <Link
          href={`/dashboard/challans/${id}`}
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to Challan
        </Link>

        <h1 className="text-3xl font-bold tracking-tight text-brand">
          Edit Challan #{challan.challan_number}
        </h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Modify challan details and items</p>
      </div>

      <EditChallanForm
        letterheads={letterheads}
        saveWalkinCustomers={tenant?.save_walkin_customers === true}
        inventoryEnabled={isFeatureEnabled(tenant, 'inventory')}
        sitesEnabled={isFeatureEnabled(tenant, 'sites')}
        walkinEnabled={isWalkinEnabled(tenant)}
        igstEnabled={tenant?.enable_igst === true}
        itemNamesEnabled={isFeatureEnabled(tenant, 'item_aliases')}
        salespersonsEnabled={salespersonsOn}
        salespersons={salespersons}
        canAddSalesperson={perms['salespersons.manage']}
        pendingEnabled={pendingEnabled}
        challan={challan}
        inventory={availableInventory}
        customers={customers}
        initialSites={sites}
      />
    </div>
  )
}
