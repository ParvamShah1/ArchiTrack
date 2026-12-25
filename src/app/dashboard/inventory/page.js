import Link from 'next/link'
import { getInventory } from '@/app/actions/inventory'
import { getProductTypes } from '@/app/actions/product-types'
import { getPermissions } from '@/lib/permission-guard'
import { getStockAlerts } from '@/app/actions/stock-levels'
import { autoFillPurchaseOrders } from '@/app/actions/purchase-orders'
import { getItemNameData } from '@/app/actions/item-names'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled, hasWholesaleFeature } from '@/lib/features'
import { productKey, realItemName } from '@/lib/item-name-key'
import InitializeInventoryButton from './initialize-inventory-button'
import InventorySearch from './inventory-search'
import ScreenHeader from '@/components/ui/screen-header'
import { ListCard, RowLink } from '@/components/ui/hub'

export default async function InventoryPage() {
  const [inventory, productTypes, perms, tenant] = await Promise.all([
    getInventory(),
    getProductTypes(),
    getPermissions(),
    getTenant(),
  ])
  const isViewer = !perms['inventory.edit']
  // Item names (wholesale feature): owner/manager manage them here by default
  const showItemNames = isFeatureEnabled(tenant, 'item_aliases') && perms['inventory.item_names']
  // Stock alerts (wholesale feature): owner/manager set levels and see the counts here by default
  const showStockAlerts = isFeatureEnabled(tenant, 'stock_alerts') && perms['inventory.stock_alerts']
  const showPurchaseOrders = isFeatureEnabled(tenant, 'purchase_orders') && perms['purchases.orders']
  if (showPurchaseOrders) await autoFillPurchaseOrders()
  // "Last purchased" in the master search: bill lines are tied to stock items only with purchase orders on
  const showLastPurchased = isFeatureEnabled(tenant, 'purchases') && isFeatureEnabled(tenant, 'purchase_orders') && perms['purchases.view']
  const alerts = showStockAlerts ? await getStockAlerts() : null
  const outCount = alerts?.out.length || 0
  const lowCount = alerts?.low.length || 0
  // Item names: the master search also finds an item by its other names (everyone)
  const otherNames = isFeatureEnabled(tenant, 'item_aliases') ? (await getItemNameData()).names : {}

  const hasNoInventory = inventory.length === 0
  const showSetup = perms['inventory.setup'] && hasWholesaleFeature(tenant) && productTypes.length > 0

  // Count items per product type
  const countByType = {}
  for (const item of inventory) {
    countByType[item.product_type] = (countByType[item.product_type] || 0) + item.quantity
  }

  // Master search: one entry per product (company-grouped rows only, like the
  // product type pages), stock totalled over all warehouses.
  const slugByType = new Map(productTypes.map(t => [t.name, t.slug]))
  const searchMap = new Map()
  const warehouseNames = new Set()
  for (const item of inventory) {
    const slug = slugByType.get(item.product_type)
    if (!item.company_id || !slug) continue
    const k = productKey(item)
    let entry = searchMap.get(k)
    if (!entry) {
      entry = { key: k, name: realItemName(item), aliases: otherNames[k] || [], slug, companyId: item.company_id, total: 0, wh: {}, ids: [] }
      searchMap.set(k, entry)
    }
    entry.ids.push(item.id)
    const qty = Number(item.quantity) || 0
    entry.total += qty
    const whName = item.warehouse?.name || 'Main'
    warehouseNames.add(whName)
    if (qty) entry.wh[whName] = (entry.wh[whName] || 0) + qty
  }
  const searchItems = [...searchMap.values()].map(({ wh, ...e }) => ({ ...e, byWarehouse: Object.entries(wh) }))

  return (
    <div>
      <ScreenHeader back="/dashboard/stock" title="Stock">
        {hasNoInventory && !isViewer && <InitializeInventoryButton />}
      </ScreenHeader>

      {(showSetup || showPurchaseOrders || showStockAlerts || showItemNames) && (
        <div className="flex flex-wrap gap-2 mb-4">
          {/* Set up items: only useful with a wholesale feature on */}
          {showSetup && (
            <Link href="/dashboard/inventory/setup" className="btn btn-secondary btn-sm">Set up items</Link>
          )}
          {showPurchaseOrders && (
            <Link href="/dashboard/purchases/orders" className="btn btn-secondary btn-sm">Purchase orders</Link>
          )}
          {showStockAlerts && (
            <Link href="/dashboard/inventory/stock-levels" className="btn btn-secondary btn-sm">Stock levels</Link>
          )}
          {showItemNames && (
            <Link href="/dashboard/inventory/item-names" className="btn btn-secondary btn-sm">Item names</Link>
          )}
        </div>
      )}

      {showStockAlerts && (outCount > 0 || lowCount > 0) && (
        <ListCard className="mb-4">
          <RowLink
            href="/dashboard/inventory/stock-alerts"
            title="Low stock"
            hint={(
              <>
                {outCount > 0 && <><span className="status-bad tabular-nums">{outCount}</span> out of stock</>}
                {outCount > 0 && lowCount > 0 && ', '}
                {lowCount > 0 && <><span className="status-warn tabular-nums">{lowCount}</span> running low</>}
              </>
            )}
          />
        </ListCard>
      )}

      {searchItems.length > 0 && <InventorySearch items={searchItems} multiWarehouse={warehouseNames.size > 1} showLastPurchased={!!showLastPurchased} />}

      {productTypes.length === 0 ? (
        <p className="muted py-6">No product types yet. Add them in Settings.</p>
      ) : (
        <>
          {/* Phone: rows */}
          <div className="list-card md:hidden">
            {productTypes.map((type) => (
              <RowLink
                key={type.id}
                href={`/dashboard/inventory/${type.slug}`}
                title={type.name}
                value={(countByType[type.name] || 0).toLocaleString('en-IN')}
                valueHint="in stock"
              />
            ))}
          </div>
          {/* Computer: one card per product type */}
          <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-4 gap-3">
            {productTypes.map((type) => (
              <Link
                key={type.id}
                href={`/dashboard/inventory/${type.slug}`}
                prefetch={false}
                className="card p-5 flex flex-col gap-3 hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
              >
                <span className="text-[17px] font-semibold break-words">{type.name}</span>
                <span className="flex items-baseline gap-2">
                  <span className="text-[32px] font-semibold leading-none tracking-tight tabular-nums">{(countByType[type.name] || 0).toLocaleString('en-IN')}</span>
                  <span className="muted text-[15px]">in stock</span>
                </span>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
