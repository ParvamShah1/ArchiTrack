import { getChallansPage } from '@/app/actions/challans'
import { getPermissions } from '@/lib/permission-guard'
import { getTenant } from '@/lib/tenant'
import { isWalkinEnabled } from '@/lib/features'
import Link from 'next/link'
import { Plus, FileText, Hourglass } from 'lucide-react'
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

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Delivery Challans</h1>
            <p className="text-neutral-600 dark:text-neutral-400 mt-1">Create and manage delivery challans</p>
          </div>

          <div className="flex flex-wrap gap-2 sm:gap-3">
            {pendingOn && (
              <Link
                prefetch={false}
                href="/dashboard/challans/pending"
                className="flex flex-1 sm:flex-none items-center justify-center gap-2 px-4 sm:px-5 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors whitespace-nowrap"
              >
                <Hourglass size={20} />
                Pending items{pendingCount > 0 ? ` (${pendingCount})` : ''}
              </Link>
            )}
            {walkinOn && perms['challans.create'] && (
            <Link
              prefetch={false}
              href="/dashboard/challans/create?walkin=true"
              className="flex flex-1 sm:flex-none items-center justify-center gap-2 px-4 sm:px-5 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors whitespace-nowrap"
            >
              <Plus size={20} />
              Walk-in Receipt
            </Link>
            )}
            {perms['challans.create'] && (
            <Link
              prefetch={false}
              href="/dashboard/challans/create"
              className="flex flex-1 sm:flex-none items-center justify-center gap-2 px-4 sm:px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors whitespace-nowrap"
            >
              <Plus size={20} />
              New Challan
            </Link>
            )}
          </div>
        </div>
      </div>

      {/* Challans List */}
      {count === 0 && !search ? (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-12 text-center">
          <FileText size={48} className="mx-auto text-neutral-400 dark:text-neutral-500 mb-4" />
          <p className="text-neutral-600 dark:text-neutral-400 text-lg mb-4">
            No challans yet
          </p>
          {perms['challans.create'] && (
          <Link
            prefetch={false}
            href="/dashboard/challans/create"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors"
          >
            <Plus size={20} />
            Create First Challan
          </Link>
          )}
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
        />
      )}
    </div>
  )
}
