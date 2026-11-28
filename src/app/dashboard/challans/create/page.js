import { getNextChallanNumber } from '@/app/actions/challans'
import { getInventory } from '@/app/actions/inventory'
import { getCustomers } from '@/app/actions/customers'
import { getLetterheads } from '@/app/actions/letterheads'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import { getSalespersons } from '@/app/actions/salespersons'
import { getUserRole } from '@/app/actions/auth'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import CreateChallanForm from './create-challan-form'
import { Suspense } from 'react'

export default async function CreateChallanPage() {
  const [nextChallanNumber, inventory, customers, letterheads, tenant, role] = await Promise.all([
    getNextChallanNumber(),
    getInventory(),
    getCustomers(),
    getLetterheads(),
    getTenant(),
    getUserRole(),
  ])
  const salespersonsOn = isFeatureEnabled(tenant, 'salespersons')
  const salespersons = salespersonsOn ? await getSalespersons() : []

  // Filter only items with stock > 0
  const availableInventory = inventory.filter(item => item.quantity > 0)

  return (
    <div>
      <div className="mb-8">
        <Link
          href="/dashboard/challans"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to Challans
        </Link>

        <h1 className="text-3xl font-bold tracking-tight text-brand">Create Challan / Receipt</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Add items from inventory or custom entries</p>
      </div>

      <Suspense>
        <CreateChallanForm
          nextChallanNumber={nextChallanNumber}
          inventory={availableInventory}
          customers={customers}
          letterheads={letterheads}
          saveWalkinCustomers={tenant?.save_walkin_customers === true}
          inventoryEnabled={isFeatureEnabled(tenant, 'inventory')}
          igstEnabled={tenant?.enable_igst === true}
          itemNamesEnabled={isFeatureEnabled(tenant, 'item_aliases')}
          salespersonsEnabled={salespersonsOn}
          salespersons={salespersons}
          canAddSalesperson={role === 'owner'}
        />
      </Suspense>
    </div>
  )
}
