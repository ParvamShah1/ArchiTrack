import { getInventory } from '@/app/actions/inventory'
import { getCompanies } from '@/app/actions/companies'
import { getProductTypeBySlug } from '@/app/actions/product-types'
import { getProductConfig } from '@/app/actions/product-config'
import { getUserRole } from '@/app/actions/auth'
import { getTenant } from '@/lib/tenant'
import Link from 'next/link'
import { ArrowLeft, Package } from 'lucide-react'
import { notFound } from 'next/navigation'
import ProductInventoryView from './product-inventory-view'

export default async function ProductInventoryPage({ params }) {
  const { slug } = await params
  const productType = await getProductTypeBySlug(slug)

  if (!productType) notFound()

  const [initialInventory, companies, config, userRole, tenant] = await Promise.all([
    getInventory(),
    getCompanies(productType.name),
    getProductConfig(productType.name),
    getUserRole(),
    getTenant(),
  ])
  const isViewer = userRole === 'viewer'

  let inventory = initialInventory

  // Self-heal: if any company for this product type has 0 inventory rows, run
  // the generator for it. This catches companies that were created when the
  // tenant's product_config still had empty grades/thicknesses (generator
  // emitted 0 rows). Subsequent visits auto-fill the grid.
  const companyIdsWithItems = new Set(
    inventory.filter(i => i.product_type === productType.name && i.company_id).map(i => i.company_id)
  )
  const missingCompanies = companies.filter(c => !companyIdsWithItems.has(c.id))
  if (missingCompanies.length > 0) {
    const { generateInventoryForCompany } = await import('@/app/actions/inventory-generator')
    for (const c of missingCompanies) {
      await generateInventoryForCompany(c.id, productType.name)
    }
    inventory = await getInventory()
  }

  const filteredInventory = inventory.filter(item => item.product_type === productType.name)

  const byCompany = filteredInventory.reduce((acc, item) => {
    const companyId = item.company_id
    if (!companyId) return acc
    const companyName = item.company?.name || 'Unknown'
    if (!acc[companyId]) {
      acc[companyId] = { id: companyId, name: companyName, items: [] }
    }
    acc[companyId].items.push(item)
    return acc
  }, {})

  const measurements = config?.measurements || []
  const thicknesses = config?.thicknesses || []
  const grades = config?.grades || []

  return (
    <div>
      <div className="mb-8">
        <Link
          href="/dashboard/inventory"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to Inventory
        </Link>

        <div className="flex flex-col md:flex-row md:justify-between md:items-start gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-brand">
              {productType.name} Inventory
            </h1>
            <p className="text-neutral-600 dark:text-neutral-400 mt-1">
              Manage {productType.name.toLowerCase()} stock by company
            </p>
          </div>

          {!isViewer && (
            <Link
              href={`/dashboard/inventory/${slug}/companies`}
              className="flex items-center gap-2 px-5 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors w-full md:w-auto justify-center"
            >
              <Package size={20} />
              Manage Companies
            </Link>
          )}
        </div>
      </div>

      <ProductInventoryView
        groupedData={byCompany}
        measurements={measurements}
        thicknesses={thicknesses}
        grades={grades}
        productType={productType.name}
        slug={slug}
        isViewer={isViewer}
        tenant={tenant}
      />
    </div>
  )
}
