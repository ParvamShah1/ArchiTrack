import { getCompany, updateCompany } from '@/app/actions/companies'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import CompanyForm from '../../company-form'
import ShowNameField from '../../show-name-field'
import ScreenHeader from '@/components/ui/screen-header'

export default async function EditCompanyPage({ params }) {
  const { slug, companyId } = await params
  const company = await getCompany(companyId)

  if (!company) notFound()

  async function handleUpdate(formData) {
    'use server'
    return updateCompany(companyId, formData)
  }

  return (
    <div>
      <ScreenHeader back={`/dashboard/inventory/${slug}/companies`} backLabel="Back to companies" title="Edit company" sub={company.product_type} />

      <CompanyForm save={handleUpdate} className="max-w-2xl">
        <input type="hidden" name="slug" value={slug} />

        <div className="flex flex-col gap-4 md:gap-5 md:card md:p-6">
          <div>
            <label htmlFor="name" className="field-label">Company name</label>
            <input type="text" id="name" name="name" required defaultValue={company.name} className="field" />
          </div>

          <ShowNameField defaultChecked={company.show_name_on_items !== false} />
        </div>

        <div className="action-bar">
          <Link href={`/dashboard/inventory/${slug}/companies`} prefetch={false} className="btn btn-secondary btn-lg hidden md:inline-flex">
            Cancel
          </Link>
          <button type="submit" className="btn btn-primary btn-lg">Save company</button>
        </div>
      </CompanyForm>
    </div>
  )
}
