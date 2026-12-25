import { createCustomer } from '@/app/actions/customers'
import Link from 'next/link'
import OpeningBalanceFields from './opening-balance-fields'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled, hasWholesaleFeature } from '@/lib/features'
import { redirect } from 'next/navigation'
import { getPermissions } from '@/lib/permission-guard'
import { getSalespersons } from '@/app/actions/salespersons'
import SalespersonPicker from '@/components/salesperson-picker'
import ScreenHeader from '@/components/ui/screen-header'
import { GSTIN_INPUT_PATTERN } from '@/lib/gstin'
import AddressFields from '../address-fields'

export default async function NewCustomerPage() {
  const [tenant, perms] = await Promise.all([getTenant(), getPermissions()])
  if (!perms['customers.create']) redirect('/dashboard/customers')
  const salespersonsOn = isFeatureEnabled(tenant, 'salespersons')
  const salespersons = salespersonsOn ? await getSalespersons() : []
  const todayStr = new Date().toISOString().split('T')[0]

  return (
    <div className="max-w-2xl">
      <ScreenHeader back="/dashboard/customers" backLabel="Back to customers" title="New customer" />

      <form action={createCustomer}>
        <div className="flex flex-col gap-5 md:rounded-2xl md:border md:border-neutral-200 md:bg-white md:p-6 dark:md:border-neutral-800 dark:md:bg-neutral-900">
          {/* Name */}
          <div>
            <label htmlFor="name" className="field-label">Customer name</label>
            <input
              type="text"
              id="name"
              name="name"
              required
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
                className="field tabular-nums"
                placeholder="9876543210"
              />
              <p className="text-[15px] muted mt-1.5">10-digit mobile number</p>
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
              maxLength={15}
              pattern={GSTIN_INPUT_PATTERN}
              title="15 characters, like 27AAPFU0939F1ZV"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className="field uppercase font-mono tracking-wide"
              placeholder="27AAPFU0939F1ZV"
            />
            <p className="text-[15px] muted mt-1.5">Shown on this customer&apos;s challans and quotations.</p>
          </div>

          {/* Address (optional): Area, City; Station for wholesale businesses */}
          <AddressFields customer={null} showStation={hasWholesaleFeature(tenant)} tenantId={tenant?.id || ''} />

          {/* Salesperson (Salespersons feature) — auto-fills wherever this customer is picked */}
          {salespersonsOn && (
            <div>
              <p className="field-label">
                Salesperson <span className="font-normal">(optional)</span>
              </p>
              <SalespersonPicker salespersons={salespersons} defaultValue={[]} canAdd={perms['salespersons.manage']} />
              <p className="text-[15px] muted mt-1.5">
                Filled in on this customer&apos;s challans, quotations and new sites. Can still be changed there.
              </p>
            </div>
          )}

          {/* Opening Balance */}
          <OpeningBalanceFields todayStr={todayStr} />
        </div>

        <div className="action-bar">
          <Link href="/dashboard/customers" className="btn btn-secondary btn-lg hidden md:inline-flex">Cancel</Link>
          <button type="submit" className="btn btn-primary btn-lg">Save customer</button>
        </div>
      </form>
    </div>
  )
}
