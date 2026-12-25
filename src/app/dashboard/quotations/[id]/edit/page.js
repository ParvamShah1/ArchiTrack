import { getQuotation } from '@/app/actions/quotations'
import { getInventory } from '@/app/actions/inventory'
import { getCustomers } from '@/app/actions/customers'
import { getLetterheads } from '@/app/actions/letterheads'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled, isWalkinEnabled } from '@/lib/features'
import { getSalespersons } from '@/app/actions/salespersons'
import { getPermissions } from '@/lib/permission-guard'
import { getSitesByCustomer } from '@/app/actions/sites'
import { notFound, redirect } from 'next/navigation'
import EditQuotationForm from './edit-quotation-form'

export default async function EditQuotationPage({ params }) {
  const { id } = await params
  const [quotation, inventory, customers, letterheads, tenant, perms] = await Promise.all([
    getQuotation(id),
    getInventory(),
    getCustomers(),
    getLetterheads(),
    getTenant(),
    getPermissions(),
  ])
  if (!perms['quotations.edit']) redirect(`/dashboard/quotations/${id}`)
  const customersEnabled = isFeatureEnabled(tenant, 'customers')
  const salespersonsOn = isFeatureEnabled(tenant, 'salespersons')
  const salespersons = salespersonsOn ? await getSalespersons() : []

  if (!quotation) notFound()

  const sites = quotation.customer_id
    ? await getSitesByCustomer(quotation.customer_id)
    : []

  const quotationInventoryIds = quotation.quotation_items
    .filter(item => item.inventory_id)
    .map(item => item.inventory_id)

  const availableInventory = inventory.filter(item =>
    item.quantity > 0 || quotationInventoryIds.includes(item.id)
  )

  return (
    <div>
      <EditQuotationForm
        letterheads={letterheads}
        quotation={quotation}
        inventory={availableInventory}
        customers={customers}
        initialSites={sites}
        customersEnabled={customersEnabled}
        inventoryEnabled={isFeatureEnabled(tenant, 'inventory')}
        sitesEnabled={isFeatureEnabled(tenant, 'sites')}
        walkinEnabled={isWalkinEnabled(tenant)}
        igstEnabled={tenant?.enable_igst === true}
        itemNamesEnabled={isFeatureEnabled(tenant, 'item_aliases')}
        salespersonsEnabled={salespersonsOn}
        salespersons={salespersons}
        canAddSalesperson={perms['salespersons.manage']}
      />
    </div>
  )
}
