import { getSite } from '@/app/actions/sites'
import { getTenant } from '@/lib/tenant'
import { getPermissions } from '@/lib/permission-guard'
import Link from 'next/link'
import ScreenHeader from '@/components/ui/screen-header'
import { notFound } from 'next/navigation'
import LaminatesSection from './laminates-section'
import DeleteSiteButton from './delete-site-button'
import ShareSitePdfButton from './share-site-pdf-button'

export default async function SiteDetailsPage({ params }) {
  const { id } = await params
  const [site, tenant, perms] = await Promise.all([getSite(id), getTenant(), getPermissions()])

  if (!site) {
    notFound()
  }

  // Back goes to this customer's site list, so their other sites are one tap away
  const customerId = site.customer_id || site.customer?.id
  const sitesBackHref = customerId ? `/dashboard/sites?customer=${encodeURIComponent(customerId)}` : '/dashboard/sites'

  const laminates = site.laminate_entries || []
  const roomCount = new Set(laminates.map(l => l.room)).size
  const owner = [site.owner_name, site.owner_phone].filter(Boolean).join(', ')

  return (
    <div>
      <ScreenHeader
        back={sitesBackHref}
        backLabel={customerId ? `Back to ${site.customer?.name ? `${site.customer.name}'s` : 'customer'} sites` : 'Back to sites'}
        title={site.flat_number}
        sub={site.customer.name}
      />

      {/* Action buttons, add form, facts, then rooms with their laminates */}
      <LaminatesSection
        siteId={id}
        laminates={laminates}
        actions={
          <>
            <ShareSitePdfButton site={site} tenant={tenant} />
            {perms['sites.edit'] && (
              <Link href={`/dashboard/sites/${id}/edit`} className="btn btn-secondary">
                Edit site
              </Link>
            )}
          </>
        }
      >
        <div className="list-card mb-6">
          <div className="row justify-between">
            <span className="row-sub shrink-0">Customer</span>
            <span className="min-w-0 text-right">
              <span className="row-title block">{site.customer.name}</span>
              {site.customer.phone && <span className="row-sub block tabular-nums">{site.customer.phone}</span>}
            </span>
          </div>
          {site.address && (
            <div className="row justify-between">
              <span className="row-sub shrink-0">Address</span>
              <span className="row-title min-w-0 text-right whitespace-pre-line">{site.address}</span>
            </div>
          )}
          {owner && (
            <div className="row justify-between">
              <span className="row-sub shrink-0">Site owner</span>
              <span className="row-title min-w-0 text-right">{owner}</span>
            </div>
          )}
          {site.salesperson && (
            <div className="row justify-between">
              <span className="row-sub shrink-0">Salesperson</span>
              <span className="row-title min-w-0 text-right">{site.salesperson}</span>
            </div>
          )}
          {site.additional_details && (
            <div className="row justify-between">
              <span className="row-sub shrink-0">Other details</span>
              <span className="row-title min-w-0 text-right whitespace-pre-line">{site.additional_details}</span>
            </div>
          )}
        </div>

        <div className="mb-3">
          <h2 className="text-[19px] font-semibold leading-tight">Laminates</h2>
          <p className="page-sub tabular-nums">
            {roomCount} {roomCount === 1 ? 'room' : 'rooms'}, {laminates.length} {laminates.length === 1 ? 'laminate' : 'laminates'}
          </p>
        </div>
      </LaminatesSection>

      {perms['sites.delete'] && (
        <div className="mt-8">
          <DeleteSiteButton siteId={id} flatNumber={site.flat_number} backHref={sitesBackHref} />
        </div>
      )}
    </div>
  )
}
