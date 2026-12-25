import { getChallan } from '@/app/actions/challans'
import { getInventory } from '@/app/actions/inventory'
import { getCustomers } from '@/app/actions/customers'
import { getLetterheads } from '@/app/actions/letterheads'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled, isWalkinEnabled } from '@/lib/features'
import { getSalespersons } from '@/app/actions/salespersons'
import { getPermissions } from '@/lib/permission-guard'
import { getSitesByCustomer } from '@/app/actions/sites'
import ScreenHeader from '@/components/ui/screen-header'
import EditChallanForm from './edit-challan-form'
import { notFound, redirect } from 'next/navigation'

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

  const availableInventory = inventory.filter(item =>
    item.quantity > 0 || challanInventoryIds.includes(item.id)
  )

  return (
    <div>
      {/* Computer: page heading. On a phone the form shows its own, one per step. */}
      <div className="hidden md:block">
        <ScreenHeader back={`/dashboard/challans/${id}`} title={`Edit challan ${challan.challan_number}`} />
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
        challan={challan}
        inventory={availableInventory}
        customers={customers}
        initialSites={sites}
      />
    </div>
  )
}
