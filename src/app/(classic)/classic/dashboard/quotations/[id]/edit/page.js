import { getQuotation } from '@/app/actions/quotations'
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
      <div className="mb-8">
        <Link
          href={`/dashboard/quotations/${id}`}
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to Quotation
        </Link>

        <h1 className="text-3xl font-bold tracking-tight text-brand">
          Edit Quotation #{quotation.quotation_number}
        </h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Modify items, discounts, and totals</p>
      </div>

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
