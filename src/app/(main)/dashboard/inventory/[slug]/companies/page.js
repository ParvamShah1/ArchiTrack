import { getCompanies } from '@/app/actions/companies'
import { getInventory } from '@/app/actions/inventory'
import { getProductTypes } from '@/app/actions/product-types'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { notFound } from 'next/navigation'
import CompanyCard from './company-card'
import ScreenHeader from '@/components/ui/screen-header'

export default async function CompaniesPage({ params }) {
  const { slug } = await params
  const [productTypes, companies, inventory] = await Promise.all([getProductTypes(), getCompanies(), getInventory()])
  const productType = productTypes.find(t => t.slug === slug)

  if (!productType) notFound()

  const stock = {}
  for (const i of inventory) {
    if (i.company_id) stock[i.company_id] = (stock[i.company_id] || 0) + (Number(i.quantity) || 0)
  }
  // The product type this was opened from comes first, then the others
  const groups = [productType, ...productTypes.filter(t => t.id !== productType.id)]
    .map(t => ({ ...t, companies: companies.filter(c => c.product_type === t.name) }))

  return (
    <div className="max-w-3xl">
      <ScreenHeader search back={`/dashboard/inventory/${slug}`} backLabel={`Back to ${productType.name}`} title="Companies">
        <Link href={`/dashboard/inventory/${slug}/companies/new`} className="btn btn-primary h-[46px] max-md:h-[44px] gap-[5px] pl-[11px] pr-[15px]">
          <Plus size={20} /> Add
        </Link>
      </ScreenHeader>

      <div className="flex flex-col gap-4">
        {groups.map(t => (t.companies.length === 0 ? (
          t.id === productType.id && <p key={t.id} className="muted py-6">No {t.name.toLowerCase()} companies yet.</p>
        ) : (
          <section key={t.id} className="flex flex-col gap-2.5">
            <h2 className="section-title">{t.name}</h2>
            <div className="list-card">
              {t.companies.map(company => (
                <CompanyCard key={company.id} company={company} slug={t.slug} stock={stock[company.id] || 0} />
              ))}
            </div>
          </section>
        )))}
      </div>
    </div>
  )
}
