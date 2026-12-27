import { getSite, updateSite } from '@/app/actions/sites'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { notFound, redirect } from 'next/navigation'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import { getSalespersons } from '@/app/actions/salespersons'
import { getPermissions } from '@/lib/permission-guard'
import SalespersonPicker from '@/classic/components/salesperson-picker'

export default async function EditSitePage({ params }) {
  const { id } = await params
  const [site, tenant, perms] = await Promise.all([getSite(id), getTenant(), getPermissions()])
  if (!perms['sites.edit']) redirect(`/dashboard/sites/${id}`)
  const salespersonsOn = isFeatureEnabled(tenant, 'salespersons')
  const salespersons = salespersonsOn ? await getSalespersons() : []

  if (!site) {
    notFound()
  }

  async function handleUpdate(formData) {
    'use server'
    return updateSite(id, formData)
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <Link
          href={`/dashboard/sites/${id}`}
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white mb-4 transition-colors"
        >
          <ArrowLeft size={20} />
          Back to Site Details
        </Link>
        <h1 className="text-3xl font-bold tracking-tight text-brand">Edit Site</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Update site information</p>
      </div>

      {/* Form */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-8 max-w-2xl">
        <form action={handleUpdate} className="space-y-6">
          {/* Customer (Read-only) */}
          <div>
            <label className="block text-sm font-medium mb-2">
              Customer
            </label>
            <div className="px-4 py-3 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-xl text-neutral-700 dark:text-neutral-300">
              {site.customer.name} • {site.customer.phone}
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">Customer cannot be changed</p>
          </div>

          {/* Site Name */}
          <div>
            <label htmlFor="flat_number" className="block text-sm font-medium mb-2">
              Site Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="flat_number"
              name="flat_number"
              required
              defaultValue={site.flat_number}
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
              placeholder="e.g., A-101, Flat 5B, Villa 3"
            />
          </div>
          {/* Site Owner */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="owner_name" className="block text-sm font-medium mb-2">
                Site Owner Name
              </label>
              <input
                type="text"
                id="owner_name"
                name="owner_name"
                defaultValue={site.owner_name || ''}
                className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
                placeholder="e.g., Mr. Sharma"
              />
            </div>
            <div>
              <label htmlFor="owner_phone" className="block text-sm font-medium mb-2">
                Owner Contact
              </label>
              <input
                type="tel"
                id="owner_phone"
                name="owner_phone"
                defaultValue={site.owner_phone || ''}
                className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
                placeholder="Phone number"
              />
            </div>
          </div>

          {/* Address */}
          <div>
            <label htmlFor="address" className="block text-sm font-medium mb-2">
              Site Address <span className="text-red-500">*</span>
            </label>
            <textarea
              id="address"
              name="address"
              required
              rows={3}
              defaultValue={site.address}
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all resize-none"
              placeholder="Enter complete address"
            />
          </div>

          {/* Salesperson — picked from the list when the Salespersons feature is on */}
          {salespersonsOn ? (
            <div>
              <label className="block text-sm font-medium mb-2">
                Salesperson <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
              </label>
              <SalespersonPicker
                salespersons={salespersons}
                defaultValue={site.salesperson_ids || []}
                legacyText={site.salesperson_ids?.length ? '' : (site.salesperson || '')}
                canAdd={perms['salespersons.manage']}
              />
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">Auto-fills into challans for this site.</p>
            </div>
          ) : (
            <div>
              <label htmlFor="salesperson" className="block text-sm font-medium mb-2">
                Salesperson <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
              </label>
              <input
                type="text"
                id="salesperson"
                name="salesperson"
                defaultValue={site.salesperson || ''}
                className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
                placeholder="Name of the salesperson for this site"
              />
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">Auto-fills into challans for this site. Leave blank to skip.</p>
            </div>
          )}


          {/* Additional Details */}
          <div>
            <label htmlFor="additional_details" className="block text-sm font-medium mb-2">
              Additional Site Details <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
            </label>
            <textarea
              id="additional_details"
              name="additional_details"
              rows={2}
              defaultValue={site.additional_details || ''}
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all resize-none"
              placeholder="Any other details about this site"
            />
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-4">
            <button
              type="submit"
              className="flex-1 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors"
            >
              Update Site
            </button>
            <Link
              href={`/dashboard/sites/${id}`}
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
