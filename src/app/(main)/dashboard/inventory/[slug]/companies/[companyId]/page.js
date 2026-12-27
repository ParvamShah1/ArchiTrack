import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getCompany } from '@/app/actions/companies'
import { getInventory } from '@/app/actions/inventory'
import { getSupplierSetup } from '@/app/actions/purchase-orders'
import { getPermissions } from '@/lib/permission-guard'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import DeleteCompanyButton from '../delete-company-button'
import ScreenHeader from '@/components/ui/screen-header'

// One company: its stock, and the ways to edit, open or delete it.
export default async function CompanyPage({ params }) {
  const { slug, companyId } = await params
  const [company, inventory, perms, tenant] = await Promise.all([getCompany(companyId), getInventory(), getPermissions(), getTenant()])
  if (!company) notFound()

  // Who supplies it (purchase orders on): its own supplier, else the product type's
  let supplier = null
  if (isFeatureEnabled(tenant, 'purchase_orders') && perms['purchases.orders']) {
    const setup = await getSupplierSetup()
    if (!setup.error) {
      const id = setup.companies.find(c => c.id === company.id)?.supplierId
        || setup.productTypes.find(t => t.name === company.product_type)?.supplierId
      supplier = setup.creditors.find(c => c.id === id)?.name || 'Not set'
    }
  }

  const stock = inventory.reduce((sum, i) => (i.company_id === company.id ? sum + (Number(i.quantity) || 0) : sum), 0)
  const list = `/dashboard/inventory/${slug}/companies`
  const facts = [
    ['Name on items', company.show_name_on_items === false ? 'Hidden' : 'Shown'],
    ...(supplier ? [['Supplier', supplier]] : []),
  ]
  const actionClass = 'btn btn-secondary h-[50px] max-md:h-[44px] px-2.5'

  return (
    <div className="max-w-2xl">
      <ScreenHeader search back={list} backLabel="Back to companies" title={company.name} sub={company.product_type} />
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="muted">In stock</span>
          <span className="text-[42px] max-md:text-[30px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{stock.toLocaleString('en-IN')}</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {perms['inventory.edit'] && <Link href={`${list}/${company.id}/edit`} className={actionClass}>Edit company</Link>}
          <Link href={`/dashboard/inventory/${slug}?company=${company.id}`} className={actionClass}>See stock</Link>
        </div>
        <dl className="list-card">
          {facts.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-4 min-h-[48px] max-md:min-h-[44px] py-2">
              <dt className="muted">{label}</dt>
              <dd className="font-semibold text-right break-words min-w-0">{value}</dd>
            </div>
          ))}
        </dl>
        {perms['inventory.delete'] && (
          <DeleteCompanyButton
            company={{ id: company.id, name: company.name }}
            backTo={list}
            className="btn h-[50px] max-md:h-[44px] text-[17px] max-md:text-[15px] bg-[#FBEAE7] text-[#B42318] hover:bg-[#F7DAD5] dark:bg-red-500/15 dark:text-red-400 dark:hover:bg-red-500/25 disabled:opacity-50"
          >
            Delete company
          </DeleteCompanyButton>
        )}
      </div>
    </div>
  )
}
