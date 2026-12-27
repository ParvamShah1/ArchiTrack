import { createCompany } from '@/app/actions/companies'
import { getProductTypeBySlug } from '@/app/actions/product-types'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { notFound, redirect } from 'next/navigation'
import ShowNameField from '../show-name-field'

export default async function NewCompanyPage({ params }) {
  const { slug } = await params
  const productType = await getProductTypeBySlug(slug)

  if (!productType) notFound()

  async function handleCreate(formData) {
    'use server'
    const result = await createCompany(formData)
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

        <h1 className="text-3xl font-bold tracking-tight text-brand">Add New Company</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Add a {productType.name.toLowerCase()} manufacturer/brand</p>
      </div>

      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-8 max-w-2xl">
        <form action={handleCreate} className="space-y-6">
          <input type="hidden" name="product_type" value={productType.name} />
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
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
              placeholder="Enter company name"
            />
          </div>

          <ShowNameField productType={productType.name} />

          <div className="flex gap-3 pt-4">
            <button
              type="submit"
              className="flex-1 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors"
            >
              Add Company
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
