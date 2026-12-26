import { getCustomer, getCustomerOpeningBalance, updateCustomer } from '@/app/actions/customers'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled, hasWholesaleFeature } from '@/lib/features'
import { getPermissions } from '@/lib/permission-guard'
import { getSalespersons } from '@/app/actions/salespersons'
import SalespersonPicker from '@/components/salesperson-picker'
import ScreenHeader from '@/components/ui/screen-header'
import { GSTIN_INPUT_PATTERN } from '@/lib/gstin'
import { formatDate } from '@/lib/utils'
import AddressFields from '../../address-fields'
import OpeningBalanceFields from '../../new/opening-balance-fields'
import EditCustomerForm from './edit-customer-form'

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

  // Changes what the customer owes, so it needs the right to record payments
  const opening = perms['customers.payments'] ? await getCustomerOpeningBalance(id) : null
  const todayStr = new Date().toISOString().split('T')[0]

  async function handleUpdate(formData) {
    'use server'
    return updateCustomer(id, formData)
  }

  return (
    <div className="max-w-2xl">
      <ScreenHeader back="/dashboard/customers" backLabel="Back to customers" title="Edit customer" sub={customer.name} />

      <EditCustomerForm action={handleUpdate}>
        <div className="flex flex-col gap-5 md:rounded-2xl md:border md:border-neutral-200 md:bg-white md:p-6 dark:md:border-neutral-800 dark:md:bg-neutral-900">
          {/* Name */}
          <div>
            <label htmlFor="name" className="field-label">Customer name</label>
            <input
              type="text"
              id="name"
              name="name"
              required
              defaultValue={customer.name}
              className="field"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Phone */}
            <div>
              <label htmlFor="phone" className="field-label">Phone number</label>
              <input
                type="tel"
                id="phone"
                name="phone"
                required
                pattern="[0-9]{10}"
                inputMode="numeric"
                defaultValue={customer.phone}
                className="field tabular-nums"
                placeholder="10-digit mobile number"
              />
            </div>

            {/* Email */}
            <div>
              <label htmlFor="email" className="field-label">
                Email <span className="font-normal">(optional)</span>
              </label>
              <input
                type="email"
                id="email"
                name="email"
                defaultValue={customer.email || ''}
                className="field"
                placeholder="customer@example.com"
              />
            </div>
          </div>

          {/* GSTIN (optional) — printed on this customer's challans and quotations */}
          <div>
            <label htmlFor="gstin" className="field-label">
              GSTIN <span className="font-normal">(optional)</span>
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
              className="field uppercase placeholder:normal-case"
              placeholder="15 characters"
            />
            <p className="text-[15px] muted mt-1.5">Shown on this customer&apos;s challans and quotations.</p>
          </div>

          {/* Address (optional): Area, City; Station for wholesale businesses */}
          <AddressFields customer={customer} showStation={hasWholesaleFeature(tenant)} tenantId={tenant?.id || ''} />

          {/* Salesperson (Salespersons feature) — auto-fills wherever this customer is picked */}
          {salespersonsOn && (
            <div>
              <p className="field-label">
                Salesperson <span className="font-normal">(optional)</span>
              </p>
              <SalespersonPicker salespersons={salespersons} defaultValue={customer.salesperson_ids || []} canAdd={perms['salespersons.manage']} />
              <p className="text-[15px] muted mt-1.5">
                Filled in on this customer&apos;s challans, quotations and new sites. Can still be changed there.
              </p>
            </div>
          )}

          {/* Opening balance: add one, or show the one already there */}
          {opening && !opening.error && (opening.data
            ? <ExistingOpeningBalance opening={opening.data} customerId={id} />
            : <OpeningBalanceFields todayStr={todayStr} />)}
        </div>
      </EditCustomerForm>
    </div>
  )
}

function ExistingOpeningBalance({ opening, customerId }) {
  const isDebit = opening.type === 'debit'
  return (
    <div>
      <p className="field-label">Opening balance</p>
      <p className="tabular-nums">
        ₹{Number(opening.amount).toLocaleString('en-IN')} {isDebit ? 'owed by the customer' : 'paid in advance'}, as on {formatDate(opening.date)}
      </p>
      <p className="text-[15px] muted mt-1">
        Recorded {isDebit
          ? <>on <Link href={`/dashboard/challans/${opening.challan_id}`} className="link">challan {opening.challan_number}</Link></>
          : <>as a payment in the <Link href={`/dashboard/customers/${customerId}/payments`} className="link">ledger</Link></>}. To change it, delete that entry and add the opening balance here again.
      </p>
    </div>
  )
}
