import { getCustomer, getAccountingOpeningBalance, getCustomerOpeningBalance, updateCustomer } from '@/app/actions/customers'
import { hasModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { notFound, redirect } from 'next/navigation'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled, hasWholesaleFeature } from '@/lib/features'
import { getPermissions } from '@/lib/permission-guard'
import { getSalespersons } from '@/app/actions/salespersons'
import SalespersonPicker from '@/components/salesperson-picker'
import { GSTIN_INPUT_PATTERN } from '@/lib/gstin'
import { formatDate } from '@/lib/utils'
import AddressFields from '../../address-fields'
import CustomerAccountingFields from '../../accounting-fields'
import OpeningBalanceFields from '../../new/opening-balance-fields'
import EditCustomerForm from './edit-customer-form'

export default async function EditCustomerPage({ params }) {
  const { id } = await params
  const customer = await getCustomer(id)
  const accountingEnabled = await hasModule(MODULES.ACCOUNTING)
  const accountingOpeningBalance = accountingEnabled ? await getAccountingOpeningBalance(id) : null

  if (!customer) {
    notFound()
  }
  const [tenant, perms] = await Promise.all([getTenant(), getPermissions()])
  if (!perms['customers.edit']) redirect('/dashboard/customers')
  const salespersonsOn = isFeatureEnabled(tenant, 'salespersons')
  const salespersons = salespersonsOn ? await getSalespersons() : []

  // Changes what the customer owes, so it needs the right to record payments
  const opening = perms['customers.payments'] ? await getCustomerOpeningBalance(id) : null
  const todayStr = new Date().toISOString().split('T')[0]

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
        <EditCustomerForm action={handleUpdate}>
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

          {/* Opening balance: add one, or show the one already there */}
          {opening && !opening.error && (opening.data
            ? <ExistingOpeningBalance opening={opening.data} customerId={id} />
            : <OpeningBalanceFields todayStr={todayStr} />)}

          {/* Accounting (GST) details — only for tenants with the module */}
          {accountingEnabled && (
            <CustomerAccountingFields
              customer={customer}
              openingBalance={accountingOpeningBalance}
              todayStr={todayStr}
            />
          )}
        </EditCustomerForm>
      </div>
    </div>
  )
}

function ExistingOpeningBalance({ opening, customerId }) {
  const isDebit = opening.type === 'debit'
  return (
    <div className="border-t border-neutral-200 dark:border-neutral-800 pt-6">
      <p className="text-sm font-medium mb-2">Opening Balance</p>
      <p className="text-sm">
        ₹{Number(opening.amount).toLocaleString('en-IN')} {isDebit ? 'owed by the customer' : 'advance from the customer'}, as on {formatDate(opening.date)}
      </p>
      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
        Recorded {isDebit ? <>on <Link href={`/dashboard/challans/${opening.challan_id}`} className="underline">challan #{opening.challan_number}</Link></> : <>as a payment in the <Link href={`/dashboard/customers/${customerId}/payments`} className="underline">ledger</Link></>}. To change it, delete that entry and add the opening balance here again.
      </p>
    </div>
  )
}
