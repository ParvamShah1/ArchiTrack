import { createSite } from '@/app/actions/sites'
import { getCustomer } from '@/app/actions/customers'
import ScreenHeader from '@/components/ui/screen-header'
import { redirect } from 'next/navigation'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import { getSalespersons } from '@/app/actions/salespersons'
import { getPermissions } from '@/lib/permission-guard'
import SalespersonPicker from '@/components/salesperson-picker'

export default async function NewSitePage({ searchParams }) {
  const params = await searchParams
  const customerId = params.customer

  if (!customerId) {
    redirect('/dashboard/sites')
  }

  const [customer, tenant, perms] = await Promise.all([getCustomer(customerId), getTenant(), getPermissions()])
  if (!perms['sites.create']) redirect('/dashboard/sites')
  const salespersonsOn = isFeatureEnabled(tenant, 'salespersons')
  const salespersons = salespersonsOn ? await getSalespersons() : []

  if (!customer) {
    redirect('/dashboard/sites')
  }

  async function handleCreate(formData) {
    'use server'
    return createSite(customerId, formData)
  }

  return (
    <div>
      <ScreenHeader
        back={`/dashboard/sites?customer=${encodeURIComponent(customerId)}`}
        title="New site"
        sub={customer.name}
      />

      <form action={handleCreate} className="max-w-2xl">
        <div className="flex flex-col gap-4 md:rounded-2xl md:bg-white md:border md:border-neutral-200 md:p-6 dark:md:bg-neutral-900 dark:md:border-neutral-800">
          <div>
            <label htmlFor="flat_number" className="field-label">Site name</label>
            <input
              type="text"
              id="flat_number"
              name="flat_number"
              required
              className="field"
              placeholder="A-101, Flat 5B, Villa 3"
            />
          </div>

          <div className="flex flex-col gap-4 md:grid md:grid-cols-2">
            <div>
              <label htmlFor="owner_name" className="field-label">Site owner name (optional)</label>
              <input
                type="text"
                id="owner_name"
                name="owner_name"
                className="field"
                placeholder="Mr. Sharma"
              />
            </div>
            <div>
              <label htmlFor="owner_phone" className="field-label">Owner contact (optional)</label>
              <input
                type="tel"
                id="owner_phone"
                name="owner_phone"
                className="field"
                placeholder="Phone number"
              />
            </div>
          </div>

          <div>
            <label htmlFor="address" className="field-label">Site address</label>
            <textarea
              id="address"
              name="address"
              required
              rows={3}
              className="field resize-none"
              placeholder="Complete address"
            />
          </div>

          {/* Salesperson: picked from the list when the Salespersons feature is on */}
          {salespersonsOn ? (
            <div>
              <label className="field-label">Salesperson (optional)</label>
              <SalespersonPicker
                salespersons={salespersons}
                defaultValue={customer.salesperson_ids || []}
                canAdd={perms['salespersons.manage']}
              />
              <p className="page-sub mt-1.5">Fills into challans for this site.</p>
            </div>
          ) : (
            <div>
              <label htmlFor="salesperson" className="field-label">Salesperson (optional)</label>
              <input
                type="text"
                id="salesperson"
                name="salesperson"
                className="field"
                placeholder="Salesperson for this site"
              />
              <p className="page-sub mt-1.5">Fills into challans for this site.</p>
            </div>
          )}

          <div>
            <label htmlFor="additional_details" className="field-label">Other details (optional)</label>
            <textarea
              id="additional_details"
              name="additional_details"
              rows={2}
              className="field resize-none"
            />
          </div>
        </div>

        <div className="action-bar">
          <button type="submit" className="btn btn-primary btn-lg">Save site</button>
        </div>
      </form>
    </div>
  )
}
