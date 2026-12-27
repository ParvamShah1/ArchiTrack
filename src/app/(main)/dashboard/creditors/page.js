import { Suspense } from 'react'
import { getCreditorsPage } from '@/app/actions/creditors'
import PhoneSearch, { hasRoomForPanel } from '@/components/purchases/phone-search'
import CreditorScreen from './creditor-screen'
import CreditorsList from './creditors-list'

// On a computer the picked creditor (?open=, else the first) opens beside the list.
export default async function CreditorsPage({ searchParams }) {
  const resolvedSearchParams = await searchParams
  const page = parseInt(resolvedSearchParams?.page, 10) || 1
  const q = resolvedSearchParams?.q || ''

  const [creditorsPage, room] = await Promise.all([getCreditorsPage({ page, search: q }), hasRoomForPanel()])
  const picked = room ? creditorsPage.data.find(c => c.id === resolvedSearchParams?.open) || creditorsPage.data[0] : null

  return (
    <CreditorsList
      creditors={creditorsPage.data}
      currentPage={creditorsPage.page}
      totalCount={creditorsPage.count}
      pageSize={creditorsPage.pageSize}
      hasSearch={!!q}
      search={<PhoneSearch />}
      selectedId={picked?.id}
      panel={picked && (
        <Suspense key={picked.id} fallback={<p className="muted py-2" role="status">Loading…</p>}>
          <CreditorScreen id={picked.id} searchParams={resolvedSearchParams} basePath="/dashboard/creditors" panel />
        </Suspense>
      )}
    />
  )
}
