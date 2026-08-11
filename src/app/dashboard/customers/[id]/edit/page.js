import { getCustomer, updateCustomer, getAccountingOpeningBalance } from '@/app/actions/customers'
import { hasModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { notFound } from 'next/navigation'
import CustomerAccountingFields from '../../accounting-fields'
import CustomerForm from '../../customer-form'

export default async function EditCustomerPage({ params }) {
  const { id } = await params
  const customer = await getCustomer(id)
  const accountingEnabled = await hasModule(MODULES.ACCOUNTING)
  const accountingOpeningBalance = accountingEnabled ? await getAccountingOpeningBalance(id) : null
  const todayStr = new Date().toISOString().split('T')[0]

  if (!customer) {
    notFound()
  }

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
        <CustomerForm action={handleUpdate} submitLabel="Update Customer" cancelHref="/dashboard/customers">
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

          {/* Accounting (GST) details — only for tenants with the module */}
          {accountingEnabled && (
            <CustomerAccountingFields
              customer={customer}
              openingBalance={accountingOpeningBalance}
              todayStr={todayStr}
            />
          )}
        </CustomerForm>
      </div>
    </div>
  )
}
