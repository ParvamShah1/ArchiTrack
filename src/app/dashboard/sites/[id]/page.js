import { getSite, getSitesByCustomer } from '@/app/actions/sites'
import { getTenant } from '@/lib/tenant'
import { getPermissions } from '@/lib/permission-guard'
import { isFeatureEnabled } from '@/lib/features'
import { Plus } from 'lucide-react'
import Link from 'next/link'
import ScreenHeader from '@/components/ui/screen-header'
import { notFound } from 'next/navigation'
import LaminatesSection from './laminates-section'
import SitePane from '../site-pane'

export default async function SiteDetailsPage({ params }) {
  const { id } = await params
  const [site, tenant, perms] = await Promise.all([getSite(id), getTenant(), getPermissions()])

  if (!site) {
    notFound()
  }

  // Back goes to this customer's site list, so their other sites are one tap away
  const customerId = site.customer_id || site.customer?.id
  const sitesBackHref = customerId ? `/dashboard/sites?customer=${encodeURIComponent(customerId)}` : '/dashboard/sites'

  const customerSites = customerId ? await getSitesByCustomer(customerId) : []
  const customer = { id: customerId, name: site.customer?.name || 'Customer' }

  // Shortcuts to pages this member may open
  const challanHref = isFeatureEnabled(tenant, 'challans') && perms['challans.create'] ? '/dashboard/challans/create' : null
  const customerHref = customerId && isFeatureEnabled(tenant, 'customers') && perms['customers.view'] && perms['customers.ledger']
    ? `/dashboard/customers/${customerId}/payments`
    : null

  return (
    <div>
      <div className="hidden md:block">
        <ScreenHeader title="Sites" sub="Laminates chosen for each customer, room by room">
          {perms['sites.create'] && (
            <Link href={customerId ? `/dashboard/sites/new?customer=${encodeURIComponent(customerId)}` : '/dashboard/sites/new'} className="btn btn-secondary">
              <Plus size={20} />
              New site
            </Link>
          )}
        </ScreenHeader>
      </div>

      <div className="md:grid md:grid-cols-[minmax(260px,1fr)_minmax(0,2.2fr)] md:gap-[18px] md:items-start">
        <SitePane sites={Array.isArray(customerSites) ? customerSites : []} customer={customer} currentId={id} />
        <LaminatesSection
          site={site}
          tenant={tenant}
          backHref={sitesBackHref}
          editHref={perms['sites.edit'] ? `/dashboard/sites/${id}/edit` : null}
          challanHref={challanHref}
          customerHref={customerHref}
        />
      </div>
    </div>
  )
}
