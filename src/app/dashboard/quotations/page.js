import { Suspense } from 'react'
import { getQuotationsPage } from '@/app/actions/quotations'
import { getPermissions } from '@/lib/permission-guard'
import { getTenant } from '@/lib/tenant'
import ListHeader from '../customers/list-header'
import QuotationList from './quotation-list'
import QuotationPanel from './quotation-panel'
import QuotationSearch from './quotation-search'

export default async function QuotationsPage({ searchParams }) {
  const resolvedSearchParams = await searchParams
  const page = parseInt(resolvedSearchParams?.page, 10) || 1
  const search = resolvedSearchParams?.q || ''

  const [quotationsResult, perms, tenant] = await Promise.all([
    getQuotationsPage({ page, search }),
    getPermissions(),
    getTenant(),
  ])

  const { data: quotations, count, pageSize } = quotationsResult

  // The quotation shown beside the list on a computer: the picked one, else the first
  const picked = quotations.find(q => q.id === resolvedSearchParams?.open) || quotations[0]

  return (
    <div>
      <ListHeader title="Quotations" addHref={perms['quotations.create'] ? '/dashboard/quotations/create' : null} addLabel="New quotation">
        <div className="hidden md:block w-[320px]"><QuotationSearch /></div>
      </ListHeader>

      {count === 0 && !search ? (
        <p className="muted py-6">No quotations yet.</p>
      ) : (
        <QuotationList
          quotations={quotations}
          canEdit={perms['quotations.edit']}
          canDelete={perms['quotations.delete']}
          currentPage={page}
          totalCount={count}
          pageSize={pageSize}
          hasSearch={!!search}
          selectedId={picked?.id}
          panel={picked && (
            <Suspense key={picked.id} fallback={<div className="card h-[480px] animate-pulse" role="status" aria-label="Loading quotation" />}>
              <QuotationPanel id={picked.id} perms={perms} tenant={tenant} />
            </Suspense>
          )}
        />
      )}
    </div>
  )
}
