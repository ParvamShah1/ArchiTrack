import { getSite, deleteSite } from '@/app/actions/sites'
import { getTenant } from '@/lib/tenant'
import { getPermissions } from '@/lib/permission-guard'
import { formatDate } from '@/lib/utils'
import Link from 'next/link'
import { ArrowLeft, MapPin, User, Edit, Trash2 } from 'lucide-react'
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

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <Link
          href={sitesBackHref}
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white mb-4 transition-colors"
        >
          <ArrowLeft size={20} />
          {customerId ? `Back to ${site.customer?.name ? `${site.customer.name}'s` : 'customer'} sites` : 'Back to Sites'}
        </Link>
        
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">{site.flat_number}</h1>
            <p className="text-neutral-600 dark:text-neutral-400 mt-1">{site.address}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <ShareSitePdfButton site={site} tenant={tenant} />
            {perms['sites.edit'] && (
            <Link
              href={`/dashboard/sites/${id}/edit`}
              className="flex items-center gap-2 px-4 py-2 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-lg transition-colors"
            >
              <Edit size={16} />
              Edit Site
            </Link>
            )}
            {perms['sites.delete'] && <DeleteSiteButton siteId={id} flatNumber={site.flat_number} backHref={sitesBackHref} />}
          </div>
        </div>
      </div>

      {/* Customer Info */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-brand text-brand-contrast rounded-lg flex items-center justify-center">
            <User size={20} />
          </div>
          <div>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">Customer</p>
            <p className="font-semibold text-neutral-900 dark:text-neutral-100">{site.customer.name}</p>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">{site.customer.phone}</p>
            {site.salesperson && (
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                Salesperson: <span className="font-medium text-neutral-900 dark:text-neutral-100">{site.salesperson}</span>
              </p>
            )}
            {(site.owner_name || site.owner_phone) && (
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                Site Owner: <span className="font-medium text-neutral-900 dark:text-neutral-100">{[site.owner_name, site.owner_phone].filter(Boolean).join(' · ')}</span>
              </p>
            )}
            {site.additional_details && (
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1 whitespace-pre-line">{site.additional_details}</p>
            )}
          </div>
        </div>
      </div>

      {/* Laminate Entries Section */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h2 className="text-xl font-bold text-brand">Laminate Entries</h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
              {new Set((site.laminate_entries || []).map(l => l.room)).size} room(s) · {site.laminate_entries?.length || 0} entries
            </p>
          </div>
        </div>

        {/* Rooms + laminate entries (form and room list are linked) */}
        <LaminatesSection siteId={id} laminates={site.laminate_entries || []} />
      </div>
    </div>
  )
}
