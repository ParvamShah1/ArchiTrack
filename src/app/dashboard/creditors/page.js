import { getCreditorsPage } from '@/app/actions/creditors'
import CreditorsList from './creditors-list'

export default async function CreditorsPage({ searchParams }) {
  const resolvedSearchParams = await searchParams
  const page = parseInt(resolvedSearchParams?.page, 10) || 1
  const q = resolvedSearchParams?.q || ''

  const creditorsPage = await getCreditorsPage({ page, search: q })

  return (
    <CreditorsList
      creditors={creditorsPage.data}
      currentPage={creditorsPage.page}
      totalCount={creditorsPage.count}
      pageSize={creditorsPage.pageSize}
      hasSearch={!!q}
    />
  )
}
