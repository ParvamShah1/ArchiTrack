import { getInventory } from '@/app/actions/inventory'
import { getCompanies } from '@/app/actions/companies'
import { getProductTypeBySlug, getProductTypes } from '@/app/actions/product-types'
import { getProductConfig } from '@/app/actions/product-config'
import { getPermissions } from '@/lib/permission-guard'
import { getWarehouses } from '@/app/actions/warehouses'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import { getStockLevelMap } from '@/app/actions/stock-levels'
import { productKey } from '@/lib/item-name-key'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import ProductInventoryView from './product-inventory-view'
import ScreenHeader from '@/components/ui/screen-header'

export default async function ProductInventoryPage({ params, searchParams }) {
  const { slug } = await params
  // ?company=<id>: opened from the Inventory master search
  const initialCompanyId = (await searchParams)?.company || ''
  const productType = await getProductTypeBySlug(slug)

  if (!productType) notFound()

  const [initialInventory, companies, config, perms, tenant, warehouses, productTypes] = await Promise.all([
    getInventory(),
    getCompanies(productType.name),
    getProductConfig(productType.name),
    getPermissions(),
    getTenant(),
    getWarehouses(),
    getProductTypes(), // the chips that switch product type
  ])
  const isViewer = !perms['inventory.edit']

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

  const filteredInventory = inventory.filter(item => item.product_type === productType.name)

  // warehouse → company → items. Rows with no warehouse (pre-migration
  // inserts) are shown under the default warehouse.
  const defaultWarehouse = warehouses.find(w => w.is_default) || warehouses[0]
  const byWarehouse = {}
  for (const w of warehouses) {
    byWarehouse[w.id] = { id: w.id, name: w.name, is_default: w.is_default, companies: {} }
  }
  for (const item of filteredInventory) {
    const companyId = item.company_id
    if (!companyId) continue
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
      for (const item of filteredInventory) {
        const k = productKey(item)
        if (k in stockLevels) stockTotals[k] = (stockTotals[k] || 0) + (Number(item.quantity) || 0)
      }
    } else {
      stockLevels = null
    }
  }

  const measurements = config?.measurements || []
  const thicknesses = config?.thicknesses || []
  const grades = config?.grades || []

  return (
    <div>
      <ScreenHeader back="/dashboard/inventory" backLabel="Back to stock" title={productType.name}>
        {!isViewer && (
          <Link href={`/dashboard/inventory/${slug}/companies`} className="btn btn-secondary btn-sm">
            Companies
          </Link>
        )}
      </ScreenHeader>

      {productTypes.length > 1 && (
        <div className="chips mb-5">
          {productTypes.map(t => (
            <Link
              key={t.id}
              href={`/dashboard/inventory/${t.slug}`}
              prefetch={false}
              aria-current={t.slug === slug ? 'page' : undefined}
              className="chip"
            >
              {t.name}
            </Link>
          ))}
        </div>
      )}

      <ProductInventoryView
        warehouses={warehouses}
        groupedData={byWarehouse}
        measurements={measurements}
        thicknesses={thicknesses}
        grades={grades}
        productType={productType.name}
        slug={slug}
        isViewer={isViewer}
        canTransfer={perms['inventory.transfer']}
        tenant={tenant}
        stockLevels={stockLevels}
        stockTotals={stockTotals}
        initialCompanyId={typeof initialCompanyId === 'string' ? initialCompanyId : ''}
      />
    </div>
  )
}
