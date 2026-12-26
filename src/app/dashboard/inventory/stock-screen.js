import Link from 'next/link'
import { getInventory } from '@/app/actions/inventory'
import { getCompanies } from '@/app/actions/companies'
import { getProductTypes } from '@/app/actions/product-types'
import { getProductConfig } from '@/app/actions/product-config'
import { getPermissions } from '@/lib/permission-guard'
import { getWarehouses } from '@/app/actions/warehouses'
import { getStockAlerts, getStockLevelMap } from '@/app/actions/stock-levels'
import { autoFillPurchaseOrders } from '@/app/actions/purchase-orders'
import { getItemNameData } from '@/app/actions/item-names'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled, hasWholesaleFeature } from '@/lib/features'
import { productKey, realItemName } from '@/lib/item-name-key'
import { notFound } from 'next/navigation'
import InitializeInventoryButton from './initialize-inventory-button'
import StockBoard from './stock-board'
import ScreenHeader from '@/components/ui/screen-header'

/**
 * Check stock: search over all stock, a chip per product type, and the open
 * type's companies and grid. /dashboard/inventory opens the first product
 * type, /dashboard/inventory/[slug] a given one.
 */
export default async function StockScreen({ slug = null, initialCompanyId = '', openMove = false }) {
  const [initialInventory, productTypes, perms, tenant] = await Promise.all([
    getInventory(),
    getProductTypes(),
    getPermissions(),
    getTenant(),
  ])
  const productType = slug ? productTypes.find(t => t.slug === slug) : productTypes[0]
  if (slug && !productType) notFound()

  const isViewer = !perms['inventory.edit']
  // Item names (wholesale feature): owner/manager manage them here by default
  const showItemNames = isFeatureEnabled(tenant, 'item_aliases') && perms['inventory.item_names']
  // Stock alerts (wholesale feature): owner/manager set levels and see the counts here by default
  const showStockAlerts = isFeatureEnabled(tenant, 'stock_alerts') && perms['inventory.stock_alerts']
  const showPurchaseOrders = isFeatureEnabled(tenant, 'purchase_orders') && perms['purchases.orders']
  if (!slug && showPurchaseOrders) await autoFillPurchaseOrders()
  // "Last purchased" in the search: bill lines are tied to stock items only with purchase orders on
  const showLastPurchased = isFeatureEnabled(tenant, 'purchases') && isFeatureEnabled(tenant, 'purchase_orders') && perms['purchases.view']
  // Set up items: only useful with a wholesale feature on
  const showSetup = perms['inventory.setup'] && hasWholesaleFeature(tenant) && productTypes.length > 0

  const [companies, config, warehouses, alerts, nameData] = await Promise.all([
    productType ? getCompanies(productType.name) : [],
    productType ? getProductConfig(productType.name) : null,
    getWarehouses(),
    showStockAlerts ? getStockAlerts() : null,
    // Item names: the search also finds an item by its other names (everyone)
    isFeatureEnabled(tenant, 'item_aliases') ? getItemNameData() : null,
  ])
  const otherNames = nameData?.names || {}

  let inventory = initialInventory

  // Self-heal: make sure every company has a row for every combination in the
  // current product_config. Covers companies created before a size/thickness/
  // grade was added in settings (and companies created while config was still
  // empty). Rows are passed in from the fetch above, so on a normal visit this
  // costs no extra queries and writes nothing.
  if (companies.length > 0 && config && warehouses.length > 0) {
    const { syncInventoryForCompany } = await import('@/app/actions/inventory-generator')
    const rowsByCompany = new Map()
    for (const i of inventory) {
      if (i.product_type !== productType.name || !i.company_id) continue
      if (!rowsByCompany.has(i.company_id)) rowsByCompany.set(i.company_id, [])
      rowsByCompany.get(i.company_id).push(i)
    }
    let changed = false
    for (const c of companies) {
      const result = await syncInventoryForCompany(c.id, productType.name, null, {
        config,
        warehouses,
        existingRows: rowsByCompany.get(c.id) || [],
      })
      if (!result.error && (result.added || result.migrated || result.removed)) changed = true
    }
    if (changed) inventory = await getInventory()
  }

  // Pieces per product type, for the chips
  const countByType = {}
  for (const item of inventory) {
    countByType[item.product_type] = (countByType[item.product_type] || 0) + item.quantity
  }
  const totalPieces = productTypes.reduce((sum, t) => sum + (countByType[t.name] || 0), 0)

  // Search: one entry per product (company-grouped rows only, like the grid),
  // stock totalled over all warehouses.
  const slugByType = new Map(productTypes.map(t => [t.name, t.slug]))
  const searchMap = new Map()
  const warehouseNames = new Set()
  for (const item of inventory) {
    const itemSlug = slugByType.get(item.product_type)
    if (!item.company_id || !itemSlug) continue
    const k = productKey(item)
    let entry = searchMap.get(k)
    if (!entry) {
      entry = { key: k, name: realItemName(item), aliases: otherNames[k] || [], slug: itemSlug, companyId: item.company_id, total: 0, wh: {}, ids: [] }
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

  const typeInventory = productType ? inventory.filter(item => item.product_type === productType.name) : []

  // warehouse → company → items. Rows with no warehouse (pre-migration
  // inserts) are shown under the default warehouse.
  const defaultWarehouse = warehouses.find(w => w.is_default) || warehouses[0]
  const byWarehouse = {}
  for (const w of warehouses) {
    byWarehouse[w.id] = { id: w.id, name: w.name, is_default: w.is_default, companies: {} }
  }
  // Other names of the items on this grid, by product
  const gridNames = {}
  for (const item of typeInventory) {
    const companyId = item.company_id
    if (!companyId) continue
    const k = productKey(item)
    if (otherNames[k]?.length) gridNames[k] = [...new Set(otherNames[k])]
    const whId = item.warehouse_id || defaultWarehouse?.id
    const bucket = byWarehouse[whId]
    if (!bucket) continue
    if (!bucket.companies[companyId]) {
      bucket.companies[companyId] = { id: companyId, name: item.company?.name || 'Unknown', items: [] }
    }
    bucket.companies[companyId].items.push(item)
  }

  // Stock alerts (wholesale feature): levels per product and the total stock of
  // each product over all warehouses, to colour low / out-of-stock cells.
  let stockLevels = null
  let stockTotals = null
  if (isFeatureEnabled(tenant, 'stock_alerts')) {
    stockLevels = await getStockLevelMap()
    if (stockLevels && Object.keys(stockLevels).length) {
      stockTotals = {}
      for (const item of typeInventory) {
        const k = productKey(item)
        if (k in stockLevels) stockTotals[k] = (stockTotals[k] || 0) + (Number(item.quantity) || 0)
      }
    } else {
      stockLevels = null
    }
  }

  const createButton = inventory.length === 0 && !isViewer ? <InitializeInventoryButton /> : null
  const pieces = `${totalPieces.toLocaleString('en-IN')} in stock${warehouses.length > 1 ? `, ${warehouses.length} warehouses` : ''}`

  // Shortcuts to the other stock screens
  const links = [
    showSetup && { href: '/dashboard/inventory/setup', label: 'Set up items' },
    showStockAlerts && { href: '/dashboard/inventory/stock-levels', label: 'Stock levels' },
    showItemNames && { href: '/dashboard/inventory/item-names', label: 'Item names' },
    showPurchaseOrders && { href: '/dashboard/purchases/orders', label: 'Purchase orders' },
  ].filter(Boolean)

  if (!productType) {
    return (
      <div>
        <ScreenHeader search back="/dashboard/stock" title="Stock">{createButton}</ScreenHeader>
        <p className="muted py-6">
          No product types yet. Add them in <Link href="/dashboard/settings" className="link">Settings</Link>.
        </p>
      </div>
    )
  }

  return (
    <StockBoard
      header={(
        <>
          <div className="md:hidden">
            <ScreenHeader search back="/dashboard/stock" title="Stock">{createButton}</ScreenHeader>
          </div>
          <div className="hidden md:flex items-center gap-4">
            <div>
              <h1 className="page-title">Stock</h1>
              <p className="page-sub tabular-nums">{pieces}</p>
            </div>
            {createButton}
          </div>
        </>
      )}
      productTypes={productTypes.map(t => ({ id: t.id, slug: t.slug, name: t.name, count: countByType[t.name] || 0 }))}
      searchItems={searchItems}
      searchMultiWarehouse={warehouseNames.size > 1}
      showLastPurchased={!!showLastPurchased}
      alerts={alerts ? { out: alerts.out, low: alerts.low } : null}
      links={links}
      showPurchaseOrders={!!showPurchaseOrders}
      initialCompanyId={initialCompanyId}
      openMove={openMove}
      view={{
        warehouses,
        groupedData: byWarehouse,
        measurements: config?.measurements || [],
        thicknesses: config?.thicknesses || [],
        grades: config?.grades || [],
        productType: productType.name,
        slug: productType.slug,
        isViewer,
        canTransfer: perms['inventory.transfer'],
        tenant,
        stockLevels,
        stockTotals,
        otherNames: gridNames,
      }}
    />
  )
}
