import { getNextChallanNumber } from '@/app/actions/challans'
import { redirect } from 'next/navigation'
import { getInventory } from '@/app/actions/inventory'
import { getCustomers } from '@/app/actions/customers'
import { getLetterheads } from '@/app/actions/letterheads'
import { getTenant, getTenantId } from '@/lib/tenant'
import { isFeatureEnabled, isWalkinEnabled } from '@/lib/features'
import { getSalespersons } from '@/app/actions/salespersons'
import { getPermissions } from '@/lib/permission-guard'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import CreateChallanForm from './create-challan-form'
import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { isPendingItemsEnabled, loadOpenPending } from '@/lib/pending-items'
import { productKey } from '@/lib/item-name-key'

// ?pending=<id>[,<id>] or ?pending_customer=<customer id>: deliver a customer's
// pending items — the challan starts with the customer and the pending lines
// that are in stock now.
export default async function CreateChallanPage({ searchParams }) {
  const params = await searchParams
  const [nextChallanNumber, inventory, customers, letterheads, tenant, perms] = await Promise.all([
    getNextChallanNumber(),
    getInventory(),
    getCustomers(),
    getLetterheads(),
    getTenant(),
    getPermissions(),
  ])
  if (!perms['challans.create']) redirect('/dashboard/challans')
  const salespersonsOn = isFeatureEnabled(tenant, 'salespersons')
  const salespersons = salespersonsOn ? await getSalespersons() : []

  const availableInventory = inventory.filter(item => item.quantity > 0)

  // With pending items on, out-of-stock items can be billed too (listed after
  // the ones in stock) and stay pending until delivered
  const pendingOn = isPendingItemsEnabled(tenant)
  const formInventory = pendingOn
    ? [...availableInventory, ...inventory.filter(item => !(item.quantity > 0))]
    : availableInventory
  let prefill = null
  let notInStock = 0
  const pendingIds = typeof params?.pending === 'string' ? params.pending.split(',').filter(Boolean) : []
  const pendingCustomer = typeof params?.pending_customer === 'string' ? params.pending_customer : ''
  if (pendingOn && (pendingIds.length || pendingCustomer)) {
    const supabase = await createClient()
    const open = await loadOpenPending(supabase, await getTenantId(), pendingIds.length ? { ids: pendingIds } : { customerId: pendingCustomer })
    const customerId = open[0]?.customerId
    const customer = customers.find(c => c.id === customerId)
    if (customer) {
      // Each pending line takes the stock row holding the most of its product
      const left = new Map(availableInventory.map(i => [i.id, Number(i.quantity) || 0]))
      const lines = []
      for (const p of open.filter(o => o.customerId === customerId)) {
        const row = availableInventory
          .filter(i => productKey(i) === p.productKey && left.get(i.id) > 0)
          .sort((a, b) => left.get(b.id) - left.get(a.id))[0]
        if (!row) { notInStock++; continue }
        const quantity = Math.min(p.remaining, Math.floor(left.get(row.id)))
        if (quantity < 1) { notInStock++; continue }
        left.set(row.id, left.get(row.id) - quantity)
        lines.push({ pendingItemId: p.id, inventoryId: row.id, quantity })
      }
      prefill = {
        customerId,
        customerName: customer.name,
        phone: customer.phone || '',
        salespersonIds: customer.salesperson_ids || [],
        lines,
      }
    }
  }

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
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">
          {prefill
            ? `Delivering pending items for ${prefill.customerName}. Change the quantities to what is going out now — the rest stays pending.`
            : 'Add items from inventory or custom entries'}
        </p>
        {prefill && notInStock > 0 && (
          <p className="mt-1 text-sm text-amber-700 dark:text-amber-400">
            {notInStock} pending {notInStock === 1 ? 'item is' : 'items are'} still out of stock and not on this challan.
          </p>
        )}
      </div>

      <Suspense>
        <CreateChallanForm
          nextChallanNumber={nextChallanNumber}
          inventory={formInventory}
          customers={customers}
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
          pendingEnabled={pendingOn}
          prefill={prefill}
        />
      </Suspense>
    </div>
  )
}
