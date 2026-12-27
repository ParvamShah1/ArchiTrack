import Link from 'next/link'
import { Pencil, Plus } from 'lucide-react'
import { formatDate, formatPhone } from '@/lib/utils'
import { customerPlace } from '@/lib/customer-address'
import DeleteCustomerButton from './delete-button'
import CustomerSearch from './customer-search'
import { textBtn } from './action-styles'
import { dueText } from './figure'
import { RupeeIcon } from '@/components/ui/hub'
import Pagination from '@/app/components/pagination'

const money = (n) => `₹${Math.abs(n).toLocaleString('en-IN')}`

/** Phone: the balance today, with "due" or "Advance" under it. */
function Balance({ pending }) {
  return (
    <>
      <span className="row-value block">{money(pending)}</span>
      {pending > 0 && <span className="status-bad text-[15px] max-md:text-[13px] block">due</span>}
      {pending < 0 && <span className="status-ok text-[15px] max-md:text-[13px] block">Advance</span>}
    </>
  )
}

export default function CustomerList({ customers, isManager, isViewer, canCreate = false, canTakePayment = false, canDelete = false, currentPage, totalCount, pageSize, hasSearch }) {
  const ledgerHref = (c) => `/dashboard/customers/${c.id}/payments`
  const editHref = (c) => `/dashboard/customers/${c.id}/edit`
  // Where a row leads: the ledger for those who may see it, else the edit form
  const rowHref = (c) => (isManager ? ledgerHref(c) : !isViewer ? editHref(c) : null)

  const empty = (
    <div className="card p-6 flex flex-col items-start gap-4">
      <p className="muted">{hasSearch ? 'No customers match your search.' : 'No customers yet.'}</p>
      {!hasSearch && canCreate && (
        <Link href="/dashboard/customers/new" className="btn btn-primary">
          <Plus size={20} />
          New customer
        </Link>
      )}
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="md:hidden"><CustomerSearch /></div>

      {customers.length === 0 ? empty : (
        <>
          {/* Phone: rows */}
          <div className="list-card md:hidden">
            {customers.map((customer) => {
              const href = rowHref(customer)
              const sub = [customer.is_walkin && 'Walk-in', customerPlace(customer) || formatPhone(customer.phone)].filter(Boolean).join(', ')
              const body = (
                <>
                  <span className="flex-1 min-w-0 flex flex-col gap-px">
                    <span className="row-title">{customer.name}</span>
                    {sub && <span className="row-sub break-words">{sub}</span>}
                  </span>
                  {isManager && (
                    <span className="shrink-0 text-right whitespace-nowrap">
                      <Balance pending={customer.total_pending} />
                    </span>
                  )}
                </>
              )
              return (
                <div key={customer.id} className="row">
                  {href ? (
                    <Link href={href} className="flex-1 min-w-0 flex items-center gap-3 min-h-[44px]">{body}</Link>
                  ) : (
                    <div className="flex-1 min-w-0 flex items-center gap-3">{body}</div>
                  )}
                  {/* The customer's own screen has Edit and Delete; without the ledger they sit here */}
                  {!isManager && canDelete && (
                    <DeleteCustomerButton id={customer.id} name={customer.name} />
                  )}
                </div>
              )
            })}
          </div>

          {/* Computer: table */}
          <div className="card overflow-hidden hidden md:block">
            <div className="overflow-x-auto">
              <table className="tbl min-w-[1000px]">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Phone</th>
                    <th>Email</th>
                    <th>Added</th>
                    {isManager && <th className="num">To pay</th>}
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((customer) => {
                    const href = rowHref(customer)
                    const body = (
                      <>
                        <span className={`font-semibold break-words ${href ? 'underline decoration-[#BDBDB4] dark:decoration-neutral-600 underline-offset-[3px]' : ''}`}>{customer.name}</span>
                        {(customer.is_walkin || customerPlace(customer)) && (
                          <span className="text-sm max-md:text-[13px] max-md:leading-[1.35] muted">{[customer.is_walkin && 'Walk-in', customerPlace(customer)].filter(Boolean).join(', ')}</span>
                        )}
                      </>
                    )
                    const nameClass = 'flex flex-col justify-center min-h-[44px]'
                    return (
                      <tr key={customer.id}>
                        <td className="!py-2.5">
                          {href ? <Link href={href} className={nameClass}>{body}</Link> : <span className={nameClass}>{body}</span>}
                        </td>
                        <td className="whitespace-nowrap">{formatPhone(customer.phone)}</td>
                        <td className="muted">{customer.email || 'Not added'}</td>
                        <td className="whitespace-nowrap">{formatDate(customer.created_at)}</td>
                        {isManager && (
                          <td className="num whitespace-nowrap">
                            <span className={`block font-semibold ${customer.total_pending > 0 ? dueText : ''}`}>{money(customer.total_pending)}</span>
                            {customer.total_pending < 0 && <span className="text-sm max-md:text-[13px] max-md:leading-[1.35] muted">advance</span>}
                          </td>
                        )}
                        <td className="!py-2.5">
                          <div className="flex items-center justify-end gap-0.5 -mr-2.5">
                            {canTakePayment && (
                              <Link href={`${ledgerHref(customer)}?take=1`} prefetch={false} aria-label={`Take payment from ${customer.name}`} className={textBtn}>
                                <RupeeIcon size={17} />
                                Take payment
                              </Link>
                            )}
                            {!isViewer && (
                              <Link href={editHref(customer)} aria-label={`Edit ${customer.name}`} className={textBtn}>
                                <Pencil size={17} />
                                Edit
                              </Link>
                            )}
                            {canDelete && (
                              <DeleteCustomerButton id={customer.id} name={customer.name} variant="text" />
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <Pagination currentPage={currentPage} totalCount={totalCount} pageSize={pageSize} />
    </div>
  )
}
