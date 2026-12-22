import { getNextQuotationNumber } from '@/app/actions/quotations'
import { getInventory } from '@/app/actions/inventory'
import { getCustomers } from '@/app/actions/customers'
import { getLetterheads } from '@/app/actions/letterheads'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled, isWalkinEnabled } from '@/lib/features'
import { getSalespersons } from '@/app/actions/salespersons'
import { getPermissions } from '@/lib/permission-guard'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { Suspense } from 'react'
import CreateQuotationForm from './create-quotation-form'

export default async function CreateQuotationPage() {
  const [nextNumber, inventory, customers, letterheads, tenant, perms] = await Promise.all([
    getNextQuotationNumber(),
    getInventory(),
    getCustomers(),
    getLetterheads(),
    getTenant(),
    getPermissions(),
  ])
  if (!perms['quotations.create']) redirect('/dashboard/quotations')
  const customersEnabled = isFeatureEnabled(tenant, 'customers')
  const salespersonsOn = isFeatureEnabled(tenant, 'salespersons')
  const salespersons = salespersonsOn ? await getSalespersons() : []

  // Inventory dropdown shows items with stock > 0 (a quotation doesn't lock stock, but
  // surfacing items with at least some stock keeps the picker meaningful)
  const availableInventory = inventory.filter(item => item.quantity > 0)

  return (
    <div>
      <div className="mb-8">
        <Link
          href="/dashboard/quotations"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to Quotations
        </Link>

        <h1 className="text-3xl font-bold tracking-tight text-brand">Create Quotation</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Draft a quote with per-item discounts; convert it later when the customer confirms</p>
      </div>

      <Suspense>
        <CreateQuotationForm
        letterheads={letterheads}
          nextQuotationNumber={nextNumber}
          inventory={availableInventory}
          customers={customers}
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
      </Suspense>
    </div>
  )
}
