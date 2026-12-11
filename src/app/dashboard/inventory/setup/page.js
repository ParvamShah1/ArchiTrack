import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { getUserRole } from '@/app/actions/auth'
import { getInventory } from '@/app/actions/inventory'
import { getCompanies } from '@/app/actions/companies'
import { getProductTypes } from '@/app/actions/product-types'
import { getProductConfig } from '@/app/actions/product-config'
import { getWarehouses } from '@/app/actions/warehouses'
import { getStockLevelMap } from '@/app/actions/stock-levels'
import { getSupplierSetup, getItemSupplierMap } from '@/app/actions/purchase-orders'
import { getSheetItemNames } from '@/app/actions/item-setup'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled, hasWholesaleFeature } from '@/lib/features'
import { productKey } from '@/lib/item-name-key'
import { sheetAxis, normalizeCode } from '@/lib/item-setup'
import ItemSheet from './item-sheet'

// Inventory → Set up items: add and edit a product type's items in one sheet
// (code, stock, low level, other names, supplier) instead of five screens.
// ?type=<slug>&company=<id>&wh=<warehouse id>
export default async function ItemSetupPage({ searchParams }) {
  const [params, tenant, role, productTypes, warehouses] = await Promise.all([
    searchParams, getTenant(), getUserRole(), getProductTypes(), getWarehouses(),
  ])
  if (!isFeatureEnabled(tenant, 'inventory')) redirect('/dashboard')
  if (!hasWholesaleFeature(tenant) || (role !== 'owner' && role !== 'manager')) redirect('/dashboard/inventory')

  const type = productTypes.find(t => t.slug === params?.type) || productTypes[0] || null
  const levelsOn = isFeatureEnabled(tenant, 'stock_alerts')
  const namesOn = isFeatureEnabled(tenant, 'item_aliases')
  const suppliersOn = isFeatureEnabled(tenant, 'purchase_orders')

  const [companies, config] = type
    ? await Promise.all([getCompanies(type.name), getProductConfig(type.name)])
    : [[], null]
  const company = companies.find(c => c.id === params?.company) || companies[0] || null
  const warehouse = warehouses.find(w => w.id === params?.wh) || warehouses.find(w => w.is_default) || warehouses[0] || null
  const defaultWh = warehouses.find(w => w.is_default) || warehouses[0] || null
  const axis = sheetAxis(config)

  let rows = []
  let supplier = null
  if (type && company && axis) {
    const [inventory, levels, names, setup, itemSuppliers] = await Promise.all([
      getInventory(),
      levelsOn ? getStockLevelMap() : null,
      namesOn ? getSheetItemNames(company.id) : {},
      suppliersOn ? getSupplierSetup() : null,
      suppliersOn ? getItemSupplierMap() : {},
    ])
    const mine = inventory.filter(i => i.product_type === type.name && i.company_id === company.id)
    const byCode = new Map()
    for (const i of mine) {
      const norm = normalizeCode(i[axis.field])
      if (!norm) continue
      const e = byCode.get(norm) || { code: i[axis.field], key: productKey(i), inventoryId: i.id, stock: null }
      if ((i.warehouse_id || defaultWh?.id) === warehouse?.id) e.stock = Number(i.quantity) || 0
      byCode.set(norm, e)
    }
    // Settings order first, then anything that only exists on stock rows
    const ordered = []
    for (const v of (config?.[axis.configKey] || [])) {
      const e = byCode.get(normalizeCode(v))
      if (e) { ordered.push(e); byCode.delete(normalizeCode(v)) }
    }
    rows = [...ordered, ...byCode.values()].map(e => ({
      code: e.code,
      stock: e.stock,
      level: levels?.[e.key] ?? null,
      names: names?.[e.key] || [],
      inventoryId: e.inventoryId,
      supplierId: itemSuppliers?.[e.key] || '',
    }))
    if (setup && !setup.error) {
      supplier = {
        creditors: setup.creditors,
        typeId: type.id,
        typeSupplierId: setup.productTypes.find(t => t.id === type.id)?.supplierId || '',
        companySupplierId: setup.companies.find(c => c.id === company.id)?.supplierId || '',
      }
    }
  }

  return (
    <div>
      <Link
        href="/dashboard/inventory"
        className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white mb-4 transition-colors"
      >
        <ArrowLeft size={20} /> Inventory
      </Link>
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Set up items</h1>
      <p className="text-neutral-600 dark:text-neutral-400 mt-1 mb-6 max-w-2xl">
        Add new items and set their stock{levelsOn ? ', low-stock level' : ''}{namesOn ? ', other names' : ''}
        {suppliersOn ? ' and supplier' : ''} in one place.
      </p>
      <ItemSheet
        key={`${type?.id}:${company?.id}:${warehouse?.id}`}
        productTypes={productTypes.map(t => ({ slug: t.slug, name: t.name }))}
        type={type ? { slug: type.slug, name: type.name } : null}
        companies={companies.map(c => ({ id: c.id, name: c.name }))}
        company={company ? { id: company.id, name: company.name } : null}
        warehouses={warehouses.map(w => ({ id: w.id, name: w.name }))}
        warehouseId={warehouse?.id || ''}
        axisLabel={axis?.label || null}
        rows={rows}
        levelsOn={levelsOn}
        namesOn={namesOn}
        supplier={supplier}
      />
    </div>
  )
}
