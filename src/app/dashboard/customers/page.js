import { getCustomersPage } from '@/app/actions/customers'
import { getPermissions } from '@/lib/permission-guard'
import { Suspense } from 'react'
import ListHeader from './list-header'
import ToCollect from './to-collect'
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
      <ListHeader title="Customers" addHref={perms['customers.create'] ? '/dashboard/customers/new' : null} addLabel="New customer" />

      {isManager && (
        <Suspense fallback={<div className="h-[74px] mb-4 md:h-6 md:-mt-4 md:mb-5" role="status" aria-label="Loading" />}>
          <ToCollect />
        </Suspense>
      )}

      <CustomerList
        customers={customers}
        isManager={isManager}
        isViewer={isViewer}
        canCreate={perms['customers.create']}
        canDelete={perms['customers.delete']}
        currentPage={page}
        totalCount={count}
        pageSize={pageSize}
        hasSearch={!!search}
      />
    </div>
  )
}
