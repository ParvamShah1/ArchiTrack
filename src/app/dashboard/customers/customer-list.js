import Link from 'next/link'
import { Pencil, Plus } from 'lucide-react'
import { formatDate, formatPhone } from '@/lib/utils'
import { customerPlace } from '@/lib/customer-address'
import DeleteCustomerButton from './delete-button'
import CustomerSearch from './customer-search'
import Pagination from '@/app/components/pagination'

const money = (n) => `₹${Math.abs(n).toLocaleString('en-IN')}`

/** "₹41,567 due" / "₹6,313 Advance" / "₹0": the customer's balance today. */
function Balance({ pending }) {
  if (pending > 0) return <><span className="row-value">{money(pending)}</span> <span className="status-warn text-[15px]">due</span></>
  if (pending < 0) return <><span className="row-value">{money(pending)}</span> <span className="status-ok text-[15px]">Advance</span></>
  return <span className="row-value muted">₹0</span>
}

export default function CustomerList({ customers, isManager, isViewer, canCreate = false, canDelete = false, currentPage, totalCount, pageSize, hasSearch }) {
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
          Customer
        </Link>
      )}
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      <CustomerSearch />

      {customers.length === 0 ? empty : (
        <>
          {/* Phone: rows */}
          <div className="list-card md:hidden">
            {customers.map((customer) => {
              const href = rowHref(customer)
              const sub = [customer.is_walkin && 'Walk-in', customerPlace(customer), formatPhone(customer.phone)].filter(Boolean).join(' · ')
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
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Phone</th>
                    <th>Email</th>
                    {isManager && <th className="num">Balance</th>}
                    <th>Added</th>
                    <th><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((customer) => (
                    <tr key={customer.id}>
                      <td>
                        {rowHref(customer) ? (
                          <Link href={rowHref(customer)} className="font-semibold hover:underline">{customer.name}</Link>
                        ) : (
                          <span className="font-semibold">{customer.name}</span>
                        )}
                        {customer.is_walkin && <span className="muted"> · Walk-in</span>}
                        {customerPlace(customer) && (
                          <p className="text-[15px] muted">{customerPlace(customer)}</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap">{formatPhone(customer.phone)}</td>
                      <td className="muted">{customer.email || '—'}</td>
                      {isManager && (
                        <td className="num whitespace-nowrap">
                          <Link href={ledgerHref(customer)} className="hover:underline">
                            <Balance pending={customer.total_pending} />
                          </Link>
                        </td>
                      )}
                      <td className="muted whitespace-nowrap">{formatDate(customer.created_at)}</td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          {isManager && (
                            <Link href={ledgerHref(customer)} className="btn btn-secondary btn-sm">Ledger</Link>
                          )}
                          {!isViewer && (
                            <Link href={editHref(customer)} aria-label={`Edit ${customer.name}`} className="btn-icon-plain">
                              <Pencil size={20} />
                            </Link>
                          )}
                          {canDelete && (
                            <DeleteCustomerButton id={customer.id} name={customer.name} />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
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
