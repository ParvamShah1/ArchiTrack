import Link from 'next/link'
import { formatDate, formatPhone } from '@/lib/utils'
import { customerPlace } from '@/lib/customer-address'
import DeleteCustomerButton from './delete-button'
import SearchInput from '@/classic/app-components/search-input'
import Pagination from '@/classic/app-components/pagination'

export default function CustomerList({ customers, isManager, isViewer, canDelete = false, currentPage, totalCount, pageSize, hasSearch }) {
  return (
    <div className="space-y-4">
      <SearchInput placeholder="Search by name, phone, email, area, city or station..." />

      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
        {/* Mobile: stacked cards */}
        <div className="md:hidden divide-y divide-neutral-200 dark:divide-neutral-800">
          {customers.length === 0 ? (
            <p className="px-4 py-12 text-center text-neutral-500 dark:text-neutral-400">
              {hasSearch ? 'No customers match your search' : 'No customers yet'}
            </p>
          ) : (
            customers.map((customer) => (
              <div key={customer.id} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-neutral-900 dark:text-neutral-100 truncate">{customer.name}{customer.is_walkin && (
                      <span className="ml-2 align-middle text-xs bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300 px-2 py-0.5 rounded-full font-medium">Walk-in</span>
                    )}</p>
                    <p className="text-sm text-neutral-700 dark:text-neutral-300">{formatPhone(customer.phone)}</p>
                    {customerPlace(customer) && (
                      <p className="text-sm text-neutral-600 dark:text-neutral-400 truncate">{customerPlace(customer)}</p>
                    )}
                    {customer.email && (
                      <p className="text-sm text-neutral-600 dark:text-neutral-400 truncate">{customer.email}</p>
                    )}
                  </div>
                  {isManager && (
                    <div className="flex-shrink-0 text-right">
                      {customer.total_pending > 0 ? (
                        <Link
                          href={`/dashboard/customers/${customer.id}/payments`}
                          className="font-semibold text-orange-600 dark:text-orange-400 hover:underline"
                        >
                          ₹{customer.total_pending.toLocaleString('en-IN')}
                        </Link>
                      ) : customer.total_pending < 0 ? (
                        <Link
                          href={`/dashboard/customers/${customer.id}/payments`}
                          className="font-semibold text-green-600 dark:text-green-400 hover:underline"
                          title="Advance balance"
                        >
                          ₹{Math.abs(customer.total_pending).toLocaleString('en-IN')} Cr
                        </Link>
                      ) : (
                        <span className="text-green-600 dark:text-green-400 font-medium">₹0</span>
                      )}
                      <p className="text-[10px] uppercase tracking-wider text-neutral-400 mt-0.5">Pending</p>
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Added {formatDate(customer.created_at)}</p>
                  <div className="flex gap-2">
                    {isManager && (
                      <Link
                        href={`/dashboard/customers/${customer.id}/payments`}
                        className="px-3 py-2 text-sm font-medium bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-lg transition-colors"
                      >
                        Payments
                      </Link>
                    )}
                    {!isViewer && (
                      <Link
                        href={`/dashboard/customers/${customer.id}/edit`}
                        className="px-3 py-2 text-sm font-medium bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-lg transition-colors"
                      >
                        Edit
                      </Link>
                    )}
                    {canDelete && (
                      <DeleteCustomerButton id={customer.id} name={customer.name} />
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop: table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full">
            <thead className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
              <tr>
                <th className="text-left px-6 py-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Name</th>
                <th className="text-left px-6 py-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Phone</th>
                <th className="text-left px-6 py-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Email</th>
                {isManager && (
                  <th className="text-left px-6 py-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Pending Payment</th>
                )}
                <th className="text-left px-6 py-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Added</th>
                <th className="text-right px-6 py-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={isManager ? 6 : 5} className="px-6 py-12 text-center text-neutral-500 dark:text-neutral-400">
                    {hasSearch ? 'No customers match your search' : 'No customers yet'}
                  </td>
                </tr>
              ) : (
                customers.map((customer) => (
                  <tr key={customer.id} className="hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <p className="font-medium text-neutral-900 dark:text-neutral-100">{customer.name}{customer.is_walkin && (
                      <span className="ml-2 align-middle text-xs bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300 px-2 py-0.5 rounded-full font-medium">Walk-in</span>
                    )}</p>
                      {customerPlace(customer) && (
                        <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">{customerPlace(customer)}</p>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <p className="text-neutral-700 dark:text-neutral-300">{formatPhone(customer.phone)}</p>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <p className="text-neutral-600 dark:text-neutral-400">{customer.email || '—'}</p>
                    </td>
                    {isManager && (
                      <td className="px-6 py-4 whitespace-nowrap">
                        {customer.total_pending > 0 ? (
                          <Link
                            href={`/dashboard/customers/${customer.id}/payments`}
                            className="font-semibold text-orange-600 dark:text-orange-400 hover:text-orange-700 hover:underline"
                          >
                            ₹{customer.total_pending.toLocaleString('en-IN')}
                          </Link>
                        ) : customer.total_pending < 0 ? (
                          <Link
                            href={`/dashboard/customers/${customer.id}/payments`}
                            className="font-semibold text-green-600 dark:text-green-400 hover:underline"
                            title="Advance balance"
                          >
                            ₹{Math.abs(customer.total_pending).toLocaleString('en-IN')} Cr
                          </Link>
                        ) : (
                          <span className="text-green-600 dark:text-green-400 font-medium">₹0</span>
                        )}
                      </td>
                    )}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <p className="text-sm text-neutral-500 dark:text-neutral-400">{formatDate(customer.created_at)}</p>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex justify-end gap-2">
                        {isManager && (
                          <Link
                            href={`/dashboard/customers/${customer.id}/payments`}
                            className="px-3 py-1.5 text-sm font-medium bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-lg transition-colors"
                          >
                            Payments
                          </Link>
                        )}
                        {!isViewer && (
                          <Link
                            href={`/dashboard/customers/${customer.id}/edit`}
                            className="px-3 py-1.5 text-sm font-medium bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-lg transition-colors"
                          >
                            Edit
                          </Link>
                        )}
                        {canDelete && (
                          <DeleteCustomerButton id={customer.id} name={customer.name} />
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Pagination currentPage={currentPage} totalCount={totalCount} pageSize={pageSize} />
    </div>
  )
}
