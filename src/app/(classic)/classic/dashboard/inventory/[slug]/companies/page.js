import { getCompanies } from '@/app/actions/companies'
import { getProductTypeBySlug } from '@/app/actions/product-types'
import Link from 'next/link'
import { ArrowLeft, Plus } from 'lucide-react'
import { notFound } from 'next/navigation'
import CompanyCard from './company-card'

export default async function CompaniesPage({ params }) {
  const { slug } = await params
  const productType = await getProductTypeBySlug(slug)

  if (!productType) notFound()

  const companies = await getCompanies(productType.name)

  return (
    <div>
      <div className="mb-8">
        <Link
          href={`/dashboard/inventory/${slug}`}
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to {productType.name} Inventory
        </Link>

        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">
              {productType.name} Companies
            </h1>
            <p className="text-neutral-600 dark:text-neutral-400 mt-1">
              Manage {productType.name.toLowerCase()} suppliers
            </p>
          </div>

          <Link
            href={`/dashboard/inventory/${slug}/companies/new`}
            className="flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors"
          >
            <Plus size={20} />
            Add Company
          </Link>
        </div>
      </div>

      {companies.length === 0 ? (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-12 text-center">
          <p className="text-neutral-600 dark:text-neutral-400 text-lg mb-4">
            No companies yet for {productType.name}.
          </p>
          <Link
            href={`/dashboard/inventory/${slug}/companies/new`}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors"
          >
            <Plus size={20} />
            Add First Company
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {companies.map(company => (
            <CompanyCard key={company.id} company={company} slug={slug} />
          ))}
        </div>
      )}
    </div>
  )
}
