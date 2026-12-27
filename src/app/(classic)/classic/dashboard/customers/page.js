import { getCustomersPage } from '@/app/actions/customers'
import { getPermissions } from '@/lib/permission-guard'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import CustomerList from './customer-list'

export default async function CustomersPage({ searchParams }) {
  const resolvedSearchParams = await searchParams
  const page = parseInt(resolvedSearchParams?.page, 10) || 1
  const search = resolvedSearchParams?.q || ''

  const [{ data: customers, count, pageSize, isManager }, perms] = await Promise.all([
    getCustomersPage({ page, search }),
    getPermissions(),
  ])
  const isViewer = !perms['customers.edit']

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Customers</h1>
          <p className="text-neutral-600 dark:text-neutral-400 mt-1">Manage your customer database</p>
        </div>

        {perms['customers.create'] && (
        <Link
          href="/dashboard/customers/new"
          className="flex items-center justify-center gap-2 w-full sm:w-auto bg-brand text-brand-contrast px-5 py-2.5 rounded-xl font-medium hover:bg-brand-dark transition-colors"
        >
          <Plus size={20} />
          Add Customer
        </Link>
        )}
      </div>

      <CustomerList
        customers={customers}
        isManager={isManager}
        isViewer={isViewer}
        canDelete={perms['customers.delete']}
        currentPage={page}
        totalCount={count}
        pageSize={pageSize}
        hasSearch={!!search}
      />
    </div>
  )
}
