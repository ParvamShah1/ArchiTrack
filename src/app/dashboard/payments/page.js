import Link from 'next/link'
import { getAllPayments } from '@/app/actions/payments'
import { requireFeaturePage } from '@/lib/feature-guard'
import { requirePermissionPage } from '@/lib/permission-guard'
import ScreenHeader from '@/components/ui/screen-header'
import Pagination from '@/app/components/pagination'
import { formatDate } from '@/lib/utils'

const PERIODS = [
  { value: 'all', label: 'All time' },
  { value: 'last7days', label: 'Last 7 days' },
  { value: 'thisMonth', label: 'This month' },
  { value: 'lastMonth', label: 'Last month' },
  { value: 'year', label: 'This year' },
  { value: 'custom', label: 'Custom' },
]

const money = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN')}`
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

// "with #1248" / "with #12, #15" / "Against a site" / "On account"
function paidFor(p) {
  if (p.challan_numbers.length > 0) return `with ${p.challan_numbers.map(n => `#${n}`).join(', ')}`
  if (p.against_site) return 'Against a site'
  return 'On account'
}

// All money received from customers, newest first.
export default async function PaymentsPage({ searchParams }) {
  // Same gate as the customer ledger
  await requireFeaturePage('customers')
  await requirePermissionPage('customers.ledger')

  const params = await searchParams
  const filter = PERIODS.some(p => p.value === params?.filter) ? params.filter : 'all'
  const startDate = isDate(params?.startDate) ? params.startDate : ''
  const endDate = isDate(params?.endDate) ? params.endDate : ''
  const page = parseInt(params?.page, 10) || 1

  const { data: payments, count, total, totalComplete, pageSize, error } = await getAllPayments({ filter, startDate, endDate, page })

  const periodHref = (value) => (value === 'all' ? '/dashboard/payments' : `/dashboard/payments?filter=${value}`)
  const periodLabel = PERIODS.find(p => p.value === filter).label

  return (
    <div className="max-w-4xl flex flex-col gap-4">
      <ScreenHeader title="Payments" />

      <div className="hero flex flex-col gap-2 -mt-1">
        <span className="hero-label">
          {totalComplete === false ? 'Received, at least' : 'Received'}
          {filter !== 'all' && filter !== 'custom' ? `, ${periodLabel.toLowerCase()}` : ''}
        </span>
        <span className="hero-value">{money(total)}</span>
      </div>

      <nav className="chips" aria-label="Period">
        {PERIODS.map(p => (
          <Link
            key={p.value}
            href={periodHref(p.value)}
            aria-current={filter === p.value ? 'page' : undefined}
            className="chip"
          >
            {p.label}
          </Link>
        ))}
      </nav>

      {filter === 'custom' && (
        <form action="/dashboard/payments" method="get" className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="filter" value="custom" />
          <div className="flex-1 min-w-[150px] md:flex-none">
            <label htmlFor="startDate" className="field-label">From</label>
            <input type="date" id="startDate" name="startDate" defaultValue={startDate} className="field" />
          </div>
          <div className="flex-1 min-w-[150px] md:flex-none">
            <label htmlFor="endDate" className="field-label">To</label>
            <input type="date" id="endDate" name="endDate" defaultValue={endDate} className="field" />
          </div>
          <button type="submit" className="btn btn-secondary h-[54px]">Show</button>
        </form>
      )}

      {error ? (
        <p className="status-bad">{error}</p>
      ) : payments.length === 0 ? (
        <p className="muted py-6">No payments in this period.</p>
      ) : (
        <>
          {/* Phone: rows */}
          <div className="list-card md:hidden">
            {payments.map(p => (
              <Link key={p.id} href={`/dashboard/customers/${p.customer_id}/payments`} prefetch={false} className="row">
                <span className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="row-title">{p.customer_name || 'Customer'}</span>
                  <span className="row-sub break-words">
                    {[formatDate(p.payment_date), p.payment_method, paidFor(p)].filter(Boolean).join(', ')}
                  </span>
                </span>
                <span className="row-value shrink-0">{money(p.amount)}</span>
              </Link>
            ))}
          </div>

          {/* Computer: table */}
          <div className="card overflow-hidden hidden md:block">
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Customer</th>
                    <th>Method</th>
                    <th>Paid for</th>
                    <th className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map(p => (
                    <tr key={p.id}>
                      <td className="whitespace-nowrap">{formatDate(p.payment_date)}</td>
                      <td>
                        <Link href={`/dashboard/customers/${p.customer_id}/payments`} prefetch={false} className="font-semibold hover:underline">
                          {p.customer_name || 'Customer'}
                        </Link>
                      </td>
                      <td>{p.payment_method}</td>
                      <td className="muted">{paidFor(p).replace(/^with /, 'Challan ')}</td>
                      <td className="num font-semibold">{money(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <Pagination currentPage={page} totalCount={count} pageSize={pageSize} />
    </div>
  )
}
