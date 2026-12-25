import Link from 'next/link'
import { Plus } from 'lucide-react'
import { getQuotationsPage } from '@/app/actions/quotations'
import { getPermissions } from '@/lib/permission-guard'
import ScreenHeader from '@/components/ui/screen-header'
import QuotationList from './quotation-list'

export default async function QuotationsPage({ searchParams }) {
  const resolvedSearchParams = await searchParams
  const page = parseInt(resolvedSearchParams?.page, 10) || 1
  const search = resolvedSearchParams?.q || ''

  const [quotationsResult, perms] = await Promise.all([
    getQuotationsPage({ page, search }),
    getPermissions(),
  ])

  const { data: quotations, count, pageSize } = quotationsResult

  return (
    <div>
      <ScreenHeader title="Quotations">
        {perms['quotations.create'] && (
          <Link href="/dashboard/quotations/create" className="btn btn-primary">
            <Plus size={20} />
            Quotation
          </Link>
        )}
      </ScreenHeader>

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
        />
      )}
    </div>
  )
}
