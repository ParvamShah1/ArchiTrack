import { getCustomersPage } from '@/app/actions/customers'
import { getPermissions } from '@/lib/permission-guard'
import { Suspense } from 'react'
import ListHeader from './list-header'
import ToCollect from './to-collect'
import CustomerSearch from './customer-search'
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
      <ListHeader
        title="Customers"
        deskTitle={isManager ? <Suspense fallback="Customers"><ToCollect heading /></Suspense> : null}
        addHref={perms['customers.create'] ? '/dashboard/customers/new' : null}
        addLabel="New customer"
      >
        <div className="hidden md:block w-80">
          <CustomerSearch placeholder="Name, phone or area" />
        </div>
      </ListHeader>

      {isManager && (
        <Suspense fallback={<div className="h-[70px] mb-4 md:hidden" role="status" aria-label="Loading" />}>
          <ToCollect />
        </Suspense>
      )}

      <CustomerList
        customers={customers}
        isManager={isManager}
        isViewer={isViewer}
        canCreate={perms['customers.create']}
        canTakePayment={isManager && perms['customers.payments']}
        canDelete={perms['customers.delete']}
        currentPage={page}
        totalCount={count}
        pageSize={pageSize}
        hasSearch={!!search}
      />
    </div>
  )
}
