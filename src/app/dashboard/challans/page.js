import { getChallansPage } from '@/app/actions/challans'
import { getPermissions } from '@/lib/permission-guard'
import { getTenant } from '@/lib/tenant'
import { isWalkinEnabled } from '@/lib/features'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import ScreenHeader from '@/components/ui/screen-header'
import { isPendingItemsEnabled } from '@/lib/pending-items'
import { getPendingCount } from '@/app/actions/pending-items'
import ChallanList from './challan-list'

export default async function ChallansPage({ searchParams }) {
  const resolvedSearchParams = await searchParams
  const page = parseInt(resolvedSearchParams?.page, 10) || 1
  const search = resolvedSearchParams?.q || ''

  const [challansResult, perms, tenant] = await Promise.all([
    getChallansPage({ page, search }),
    getPermissions(),
    getTenant(),
  ])

  const trackSignedChallans = tenant?.track_signed_challans === true
  const highlightPendingReceipts = tenant?.highlight_pending_receipts === true

  const { data: challans, count, pageSize } = challansResult
  // Pending items: what customers ordered that wasn't in stock
  const pendingOn = isPendingItemsEnabled(tenant)
  const walkinOn = isWalkinEnabled(tenant)
  const pendingCount = pendingOn ? await getPendingCount() : 0

  // Today's date in India, so the list can head today's challans "Today"
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

  const canCreate = perms['challans.create']
  const sideLinks = [
    walkinOn && canCreate && { href: '/dashboard/challans/create?walkin=true', label: 'Walk-in receipt' },
    pendingOn && { href: '/dashboard/challans/pending', label: `Pending items${pendingCount > 0 ? ` (${pendingCount})` : ''}` },
    perms['challans.returns'] && { href: '/dashboard/challans/returns', label: 'Goods return' },
  ].filter(Boolean)

  return (
    <div>
      <ScreenHeader title="Challans">
        {sideLinks.map(l => (
          <Link key={l.href} prefetch={false} href={l.href} className="btn btn-secondary hidden md:inline-flex">
            {l.label}
          </Link>
        ))}
        {canCreate && (
          <Link prefetch={false} href="/dashboard/challans/create" className="btn btn-primary">
            <Plus size={20} />
            Challan
          </Link>
        )}
      </ScreenHeader>

      {count === 0 && !search ? (
        <div className="flex flex-col gap-4">
          {sideLinks.length > 0 && (
            <div className="md:hidden flex flex-wrap gap-2">
              {sideLinks.map(l => (
                <Link key={l.href} prefetch={false} href={l.href} className="btn btn-secondary flex-1">{l.label}</Link>
              ))}
            </div>
          )}
          <div className="flex flex-col items-center gap-4 py-8">
            <p className="muted">No challans yet.</p>
            {canCreate && (
              <Link prefetch={false} href="/dashboard/challans/create" className="btn btn-primary">New challan</Link>
            )}
          </div>
        </div>
      ) : (
        <ChallanList
          challans={challans}
          canEdit={perms['challans.edit']}
          canDelete={perms['challans.delete']}
          currentPage={page}
          totalCount={count}
          pageSize={pageSize}
          trackSignedChallans={trackSignedChallans}
          highlightPendingReceipts={highlightPendingReceipts}
          hasSearch={!!search}
          walkinOn={walkinOn}
          today={today}
        >
          {sideLinks.length > 0 && (
            <div className="md:hidden flex flex-wrap gap-2">
              {sideLinks.map(l => (
                <Link key={l.href} prefetch={false} href={l.href} className="btn btn-secondary flex-1">{l.label}</Link>
              ))}
            </div>
          )}
        </ChallanList>
      )}
    </div>
  )
}
