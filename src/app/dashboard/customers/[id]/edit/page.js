import { getCustomer, updateCustomer } from '@/app/actions/customers'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { notFound, redirect } from 'next/navigation'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled, hasWholesaleFeature } from '@/lib/features'
import { getPermissions } from '@/lib/permission-guard'
import { getSalespersons } from '@/app/actions/salespersons'
import SalespersonPicker from '@/components/salesperson-picker'
import { GSTIN_INPUT_PATTERN } from '@/lib/gstin'
import AddressFields from '../../address-fields'

export default async function EditCustomerPage({ params }) {
  const { id } = await params
  const customer = await getCustomer(id)

  if (!customer) {
    notFound()
  }
  const [tenant, perms] = await Promise.all([getTenant(), getPermissions()])
  if (!perms['customers.edit']) redirect('/dashboard/customers')
  const salespersonsOn = isFeatureEnabled(tenant, 'salespersons')
  const salespersons = salespersonsOn ? await getSalespersons() : []

  async function handleUpdate(formData) {
    'use server'
    return updateCustomer(id, formData)
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <Link
          href="/dashboard/customers"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white mb-4 transition-colors"
        >
          <ArrowLeft size={20} />
          Back to Customers
        </Link>
        <h1 className="text-3xl font-bold tracking-tight text-brand">Edit Customer</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Update customer information</p>
      </div>

      {/* Form */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-8 max-w-2xl">
        <form action={handleUpdate} className="space-y-6">
          {/* Name */}
          <div>
            <label htmlFor="name" className="block text-sm font-medium mb-2">
              Customer Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="name"
              name="name"
              required
              defaultValue={customer.name}
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
              placeholder="Enter customer name"
            />
          </div>

          {/* Phone */}
          <div>
            <label htmlFor="phone" className="block text-sm font-medium mb-2">
              Phone Number <span className="text-red-500">*</span>
            </label>
            <input
              type="tel"
              id="phone"
              name="phone"
              required
              pattern="[0-9]{10}"
              defaultValue={customer.phone}
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
              placeholder="9876543210"
            />
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">10-digit mobile number</p>
          </div>

          {/* Email */}
          <div>
            <label htmlFor="email" className="block text-sm font-medium mb-2">
              Email Address <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
            </label>
            <input
              type="email"
              id="email"
              name="email"
              defaultValue={customer.email || ''}
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
              placeholder="customer@example.com"
            />
          </div>

          {/* GSTIN (optional) — printed on this customer's challans and quotations */}
          <div>
            <label htmlFor="gstin" className="block text-sm font-medium mb-2">
              GSTIN <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
            </label>
            <input
              type="text"
              id="gstin"
              name="gstin"
              defaultValue={customer.gstin || ''}
              maxLength={15}
              pattern={GSTIN_INPUT_PATTERN}
              title="15 characters, like 27AAPFU0939F1ZV"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className="w-full px-4 py-3 text-base uppercase font-mono tracking-wide bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
              placeholder="27AAPFU0939F1ZV"
            />
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">Shown on this customer&apos;s challans and quotations.</p>
          </div>

          {/* Address (optional): Area, City; Station for wholesale businesses */}
          <AddressFields customer={customer} showStation={hasWholesaleFeature(tenant)} tenantId={tenant?.id || ''} />

          {/* Salesperson (Salespersons feature) — auto-fills wherever this customer is picked */}
          {salespersonsOn && (
            <div>
              <label className="block text-sm font-medium mb-2">
                Salesperson <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
              </label>
              <SalespersonPicker salespersons={salespersons} defaultValue={customer.salesperson_ids || []} canAdd={perms['salespersons.manage']} />
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                Filled in automatically on this customer&apos;s challans, quotations and new sites. Can still be changed there.
              </p>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3 pt-4">
            <button
              type="submit"
              className="flex-1 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors"
            >
              Update Customer
            </button>
            <Link
              href="/dashboard/customers"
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
