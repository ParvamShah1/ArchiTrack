import { createCompany } from '@/app/actions/companies'
import { getProductTypes } from '@/app/actions/product-types'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import ProductTypeField from './product-type-field'
import CompanyForm from '../company-form'
import ShowNameField from '../show-name-field'
import ScreenHeader from '@/components/ui/screen-header'

export default async function NewCompanyPage({ params }) {
  const { slug } = await params
  const productTypes = await getProductTypes()
  const productType = productTypes.find(t => t.slug === slug)

  if (!productType) notFound()

  return (
    <div>
      <ScreenHeader back={`/dashboard/inventory/${slug}/companies`} backLabel="Back to companies" title="Add company" />

      <CompanyForm save={createCompany} className="group max-w-2xl">
        <div className="flex flex-col gap-4 md:gap-5 md:card md:p-6">
          <ProductTypeField productTypes={productTypes.map(t => ({ slug: t.slug, name: t.name }))} initialSlug={slug} />

          <div>
            <label htmlFor="name" className="field-label">Company name</label>
            <input type="text" id="name" name="name" required className="field" />
          </div>

          <ShowNameField />
        </div>

        <div className="action-bar">
          <Link href={`/dashboard/inventory/${slug}/companies`} prefetch={false} className="btn btn-secondary btn-lg hidden md:inline-flex">
            Cancel
          </Link>
          <button type="submit" className="btn btn-primary btn-lg group-invalid:bg-neutral-100 group-invalid:text-neutral-600 dark:group-invalid:bg-neutral-800 dark:group-invalid:text-neutral-400">Add company</button>
        </div>
      </CompanyForm>
    </div>
  )
}
