import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getChallansPage } from '@/app/actions/challans'
import { can } from '@/lib/permission-guard'
import ScreenHeader from '@/components/ui/screen-header'
import { SearchButton } from '@/components/ui/hub'
import Pagination from '@/app/components/pagination'
import ChallanSearch from '../challan-search'
import { PaidWord } from '../challan-list'
import { money, shortDate } from '../challan-figures'
import { getTenant } from '@/lib/tenant'


// Goods return: pick the challan the goods came from, then record the return on it.
export default async function GoodsReturnPage({ searchParams }) {
  const params = await searchParams
  const page = parseInt(params?.page, 10) || 1
  const search = typeof params?.q === 'string' ? params.q : ''

  const [allowed, result, tenant] = await Promise.all([can('challans.returns'), getChallansPage({ page, search }), getTenant()])
  if (!allowed) redirect('/dashboard/challans')
  const { data: challans, count, pageSize } = result

  return (
    // The computer has no back arrow here: the tabs above do that job
    <div className="max-w-3xl flex flex-col md:[&>header>a]:hidden">
      <ScreenHeader back="/dashboard/challans" backLabel="Back to challans" title="Goods return" sub="Which challan are they from?">
        <span className="contents md:hidden"><SearchButton /></span>
      </ScreenHeader>

      <ChallanSearch placeholder="Search challans" />

      {challans.length === 0 ? (
        <p className="muted py-8 text-center">{search ? 'No challans match your search.' : 'No challans yet.'}</p>
      ) : (
        <div className="list-card mt-4">
          {challans.map(c => (
            <Link
              key={c.id}
              prefetch={false}
              href={`/dashboard/challans/${c.id}/return?from=${encodeURIComponent('/dashboard/challans/returns')}`}
              className="row"
            >
              <span className="flex-1 min-w-0 flex flex-col gap-px">
                <span className="row-title">{c.customer_name}</span>
                <span className="row-sub">#{c.challan_number}, {shortDate(c.date)}{c.is_walkin && ', walk-in'}</span>
              </span>
              <span className="shrink-0 flex flex-col items-end text-right">
                <span className="row-value">{money(c.total_amount)}</span>
                {tenant?.highlight_pending_receipts === true && <PaidWord challan={c} />}
              </span>
            </Link>
          ))}
        </div>
      )}

      <Pagination currentPage={page} totalCount={count} pageSize={pageSize} />
    </div>
  )
}
