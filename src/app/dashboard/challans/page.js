import { getChallansPage } from '@/app/actions/challans'
import { getPermissions } from '@/lib/permission-guard'
import { getTenant } from '@/lib/tenant'
import { isWalkinEnabled } from '@/lib/features'
import { Suspense } from 'react'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import ScreenHeader from '@/components/ui/screen-header'
import { SearchButton } from '@/components/ui/hub'
import { isPendingItemsEnabled } from '@/lib/pending-items'
import { getPendingCount } from '@/app/actions/pending-items'
import ChallanList from './challan-list'
import ChallanPanel, { PanelLoading } from './challan-panel'
import ChallanSearch from './challan-search'
import { btnGrid, gridBtn } from './styles'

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

  const phoneLinks = sideLinks.length > 0 && (
    <div className={`md:hidden ${btnGrid}`}>
      {sideLinks.map(l => (
        <Link key={l.href} prefetch={false} href={l.href} className={gridBtn}>{l.label}</Link>
      ))}
    </div>
  )

  // The challan shown beside the list on a computer: the picked one, else the first
  const picked = challans.find(c => c.id === resolvedSearchParams?.open) || challans[0]
  const listParams = new URLSearchParams()
  if (search) listParams.set('q', search)
  if (page > 1) listParams.set('page', String(page))
  const listHref = `/dashboard/challans${listParams.size ? `?${listParams}` : ''}`

  return (
    <div>
      {/* The computer has no back arrow here: the tabs above do that job */}
      <div className="md:[&>header>a]:hidden">
        <ScreenHeader back="/dashboard/sell" backLabel="Back to Sell" title="Challans">
          <span className="contents md:hidden"><SearchButton /></span>
          {canCreate && (
            <Link prefetch={false} href="/dashboard/challans/create" className="btn btn-primary h-[46px] gap-1.5 pl-3 pr-4 md:hidden">
              <Plus size={20} />
              Challan
            </Link>
          )}
          <div className="hidden md:block w-[350px]">
            <ChallanSearch placeholder="Number, customer or salesperson" />
          </div>
        </ScreenHeader>
      </div>

      {count === 0 && !search ? (
        <div className="flex flex-col gap-4">
          {phoneLinks}
          {sideLinks.length > 0 && (
            <div className="chips hidden md:flex">
              {sideLinks.map(l => <Link key={l.href} prefetch={false} href={l.href} className="chip">{l.label}</Link>)}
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
          links={sideLinks}
          selectedId={picked?.id}
          panel={picked && (
            <Suspense key={picked.id} fallback={<PanelLoading />}>
              <ChallanPanel id={picked.id} perms={perms} trackSigned={trackSignedChallans} listHref={listHref} />
            </Suspense>
          )}
        >
          {phoneLinks}
        </ChallanList>
      )}
    </div>
  )
}
