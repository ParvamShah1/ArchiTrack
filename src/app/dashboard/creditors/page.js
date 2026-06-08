import { getCreditorsPage } from '@/app/actions/creditors'
import { getUserRole } from '@/app/actions/auth'
import CreditorsList from './creditors-list'

export default async function CreditorsPage({ searchParams }) {
  const resolvedSearchParams = await searchParams
  const page = parseInt(resolvedSearchParams?.page, 10) || 1
  const q = resolvedSearchParams?.q || ''

  const [creditorsPage, userRole] = await Promise.all([
    getCreditorsPage({ page, search: q }),
    getUserRole(),
  ])

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-brand">Creditors</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Suppliers you owe — manage their product price lists</p>
      </div>
      <CreditorsList
        creditors={creditorsPage.data}
        currentPage={creditorsPage.page}
        totalCount={creditorsPage.count}
        pageSize={creditorsPage.pageSize}
        hasSearch={!!q}
        userRole={userRole}
      />
    </div>
  )
}
