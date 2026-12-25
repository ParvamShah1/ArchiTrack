import { getCompanies } from '@/app/actions/companies'
import { getProductTypeBySlug } from '@/app/actions/product-types'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { notFound } from 'next/navigation'
import CompanyCard from './company-card'
import ScreenHeader from '@/components/ui/screen-header'

export default async function CompaniesPage({ params }) {
  const { slug } = await params
  const productType = await getProductTypeBySlug(slug)

  if (!productType) notFound()

  const companies = await getCompanies(productType.name)

  return (
    <div className="max-w-3xl">
      <ScreenHeader back={`/dashboard/inventory/${slug}`} backLabel={`Back to ${productType.name}`} title="Companies" sub={productType.name}>
        <Link href={`/dashboard/inventory/${slug}/companies/new`} className="btn btn-primary">
          <Plus size={20} /> Add
        </Link>
      </ScreenHeader>

      {companies.length === 0 ? (
        <p className="muted py-6">No {productType.name.toLowerCase()} companies yet.</p>
      ) : (
        <div className="list-card">
          {companies.map(company => (
            <CompanyCard key={company.id} company={company} slug={slug} />
          ))}
        </div>
      )}
    </div>
  )
}
