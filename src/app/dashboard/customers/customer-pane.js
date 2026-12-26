import Link from 'next/link'
import { getCustomersPage } from '@/app/actions/customers'
import { customerPlace } from '@/lib/customer-address'
import { formatPhone } from '@/lib/utils'
import Pagination from '@/app/components/pagination'
import CustomerSearch from './customer-search'

const money = (n) => `₹${Math.abs(n).toLocaleString('en-IN')}`

/** The customer list beside the open customer (computer only). */
export default async function CustomerPane({ currentId, search, page }) {
  const { data: customers, count, pageSize, isManager } = await getCustomersPage({ page, search })
  // Moving to another customer keeps the search and page of this list
  const keep = new URLSearchParams()
  if (search) keep.set('q', search)
  if (page > 1) keep.set('page', String(page))
  const query = keep.size ? `?${keep}` : ''

  return (
    <div className="card px-5 pt-4 pb-3">
      <CustomerSearch placeholder="Name or phone number" />
      {customers.length === 0 ? (
        <p className="muted py-6">{search ? 'No customers match your search.' : 'No customers yet.'}</p>
      ) : (
        <nav aria-label="Customers" className="mt-2 -mx-2.5 flex flex-col gap-0.5 max-h-[70vh] overflow-y-auto">
          {customers.map(c => (
            <Link
              key={c.id}
              prefetch={false}
              href={`/dashboard/customers/${c.id}/payments${query}`}
              aria-current={c.id === currentId ? 'page' : undefined}
              className={`shrink-0 flex items-center justify-between gap-3 min-h-[62px] px-3 py-1.5 rounded-[14px] ${c.id === currentId
                ? 'bg-[color-mix(in_srgb,var(--color-brand)_45%,white)] dark:bg-white/10'
                : 'hover:bg-neutral-50 dark:hover:bg-white/5'}`}
            >
              <span className="min-w-0 flex flex-col">
                <span className="font-semibold break-words">{c.name}</span>
                <span className="row-sub">{customerPlace(c) || formatPhone(c.phone)}</span>
              </span>
              {isManager && (
                <span className="shrink-0 text-right">
                  <span className="font-semibold tabular-nums">{money(c.total_pending)}</span>
                  {c.total_pending < 0 && <span className="block text-[15px] status-ok">Advance</span>}
                </span>
              )}
            </Link>
          ))}
        </nav>
      )}
      <Pagination currentPage={page} totalCount={count} pageSize={pageSize} />
    </div>
  )
}
