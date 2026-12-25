import { getCustomersPage } from '@/app/actions/customers'
import { getPermissions } from '@/lib/permission-guard'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import ScreenHeader from '@/components/ui/screen-header'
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
    <div className="max-w-5xl">
      <ScreenHeader title="Customers">
        {perms['customers.create'] && (
          <Link href="/dashboard/customers/new" className="btn btn-primary">
            <Plus size={20} />
            Customer
          </Link>
        )}
      </ScreenHeader>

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
