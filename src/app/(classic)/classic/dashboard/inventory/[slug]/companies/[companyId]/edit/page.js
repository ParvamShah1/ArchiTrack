import { getCompany, updateCompany } from '@/app/actions/companies'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { notFound, redirect } from 'next/navigation'
import ShowNameField from '../../show-name-field'

export default async function EditCompanyPage({ params }) {
  const { slug, companyId } = await params
  const company = await getCompany(companyId)

  if (!company) notFound()

  async function handleUpdate(formData) {
    'use server'
    const result = await updateCompany(companyId, formData)
    if (result?.error) return result
    redirect(`/dashboard/inventory/${slug}/companies`)
  }

  return (
    <div>
      <div className="mb-8">
        <Link
          href={`/dashboard/inventory/${slug}/companies`}
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4 transition-colors"
        >
          <ArrowLeft size={20} />
          Back to Companies
        </Link>

        <h1 className="text-3xl font-bold tracking-tight text-brand">Edit Company</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Update company information</p>
      </div>

      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-8 max-w-2xl">
        <form action={handleUpdate} className="space-y-6">
          <input type="hidden" name="slug" value={slug} />

          <div>
            <label htmlFor="name" className="block text-sm font-medium mb-2">
              Company Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="name"
              name="name"
              required
              defaultValue={company.name}
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
              placeholder="Enter company name"
            />
          </div>

          <ShowNameField defaultChecked={company.show_name_on_items !== false} productType={company.product_type} />

          <div className="flex gap-3 pt-4">
            <button
              type="submit"
              className="flex-1 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors"
            >
              Update Company
            </button>
            <Link
              href={`/dashboard/inventory/${slug}/companies`}
              className="px-6 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors text-center"
            >
              Cancel
            </Link>
          </div>
        </form>
      </div>
    </div>
  )
}
