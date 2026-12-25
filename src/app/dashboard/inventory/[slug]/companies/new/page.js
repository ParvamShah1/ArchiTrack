import { createCompany } from '@/app/actions/companies'
import { getProductTypeBySlug } from '@/app/actions/product-types'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import ShowNameField from '../show-name-field'
import ScreenHeader from '@/components/ui/screen-header'

export default async function NewCompanyPage({ params }) {
  const { slug } = await params
  const productType = await getProductTypeBySlug(slug)

  if (!productType) notFound()

  return (
    <div>
      <ScreenHeader back={`/dashboard/inventory/${slug}/companies`} backLabel="Back to companies" title="Add company" sub={productType.name} />

      <form action={createCompany} className="max-w-2xl">
        <input type="hidden" name="product_type" value={productType.name} />
        <input type="hidden" name="slug" value={slug} />

        <div className="flex flex-col gap-5 md:card md:p-6">
          <div>
            <label htmlFor="name" className="field-label">Company name</label>
            <input type="text" id="name" name="name" required className="field" />
          </div>

          <ShowNameField productType={productType.name} />
        </div>

        <div className="action-bar">
          <Link href={`/dashboard/inventory/${slug}/companies`} className="btn btn-secondary btn-lg hidden md:inline-flex">
            Cancel
          </Link>
          <button type="submit" className="btn btn-primary btn-lg">Add company</button>
        </div>
      </form>
    </div>
  )
}
