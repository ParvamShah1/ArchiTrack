import Link from 'next/link'
import { Plus, FileText } from 'lucide-react'
import { getQuotationsPage } from '@/app/actions/quotations'
import { getPermissions } from '@/lib/permission-guard'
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
      <div className="mb-8">
        <div className="flex justify-between items-start flex-wrap gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-brand">Quotations</h1>
            <p className="text-neutral-600 dark:text-neutral-400 mt-1">Draft and share quotes with discounts; convert into challans or receipts</p>
          </div>

          {perms['quotations.create'] && (
          <Link
            href="/dashboard/quotations/create"
            className="flex items-center gap-2 px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors"
          >
            <Plus size={20} />
            New Quotation
          </Link>
          )}
        </div>
      </div>

      {count === 0 && !search ? (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-12 text-center">
          <FileText size={48} className="mx-auto text-neutral-400 dark:text-neutral-500 mb-4" />
          <p className="text-neutral-600 dark:text-neutral-400 text-lg mb-4">No quotations yet</p>
          {perms['quotations.create'] && (
          <Link
            href="/dashboard/quotations/create"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors"
          >
            <Plus size={20} />
            Create First Quotation
          </Link>
          )}
        </div>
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
