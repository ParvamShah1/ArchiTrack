import { getNextChallanNumber } from '@/app/actions/challans'
import { redirect } from 'next/navigation'
import { getInventory } from '@/app/actions/inventory'
import { getCustomers } from '@/app/actions/customers'
import { getLetterheads } from '@/app/actions/letterheads'
import { getTenant, getTenantId } from '@/lib/tenant'
import { isFeatureEnabled, isWalkinEnabled } from '@/lib/features'
import { getSalespersons } from '@/app/actions/salespersons'
import { getPermissions } from '@/lib/permission-guard'
import CreateChallanForm from './create-challan-form'
import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { isPendingItemsEnabled, loadOpenPending } from '@/lib/pending-items'
import { productKey } from '@/lib/item-name-key'

// ?pending=<id>[,<id>] or ?pending_customer=<customer id>: deliver a customer's
// pending items — the challan starts with the customer and the pending lines
// that are in stock now.
// ?customer=<customer id>: start with this customer picked (phone Home); a phone
// opens at the items step.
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

  const startCustomer = !prefill && params?.walkin !== 'true' && typeof params?.customer === 'string'
    ? customers.find(c => c.id === params.customer)
    : null
  if (startCustomer) {
    prefill = {
      customerId: startCustomer.id,
      customerName: startCustomer.name,
      phone: startCustomer.phone || '',
      salespersonIds: startCustomer.salesperson_ids || [],
      lines: [],
      startAtItems: true,
    }
  }

  return (
    <div>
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
          notice={prefill && !prefill.startAtItems && (
            <>
              <p className="page-sub mb-4">
                Delivering pending items for {prefill.customerName}. Change the quantities to what is going out now. The rest stays pending.
              </p>
              {notInStock > 0 && (
                <p className="mb-4 text-[15px] max-md:text-[13px] status-warn">
                  {notInStock} pending {notInStock === 1 ? 'item is' : 'items are'} still out of stock and not on this challan.
                </p>
              )}
            </>
          )}
        />
      </Suspense>
    </div>
  )
}
