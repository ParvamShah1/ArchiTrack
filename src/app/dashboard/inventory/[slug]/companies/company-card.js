import { Pencil, Trash2 } from 'lucide-react'
import Link from 'next/link'
import DeleteCompanyButton from './delete-company-button'

/** One company in the list: opens the company; on a computer it can also be edited or deleted here. */
export default function CompanyCard({ company, slug, stock }) {
  const href = `/dashboard/inventory/${slug}/companies/${company.id}`
  return (
    <div className="flex items-center gap-1">
      <Link href={href} prefetch={false} className="row flex-1 min-w-0">
        <span className="flex-1 min-w-0 flex flex-col gap-px">
          <span className="row-title">{company.name}</span>
          <span className="row-sub">
            {company.show_name_on_items === false ? 'Name hidden on items' : 'Name shown on items'}
          </span>
        </span>
        <span className="shrink-0 flex flex-col items-end">
          <span className="row-value">{stock.toLocaleString('en-IN')}</span>
          <span className="row-sub font-semibold">in stock</span>
        </span>
      </Link>
      <div className="hidden md:flex items-center pl-3">
        <Link href={`${href}/edit`} prefetch={false} className="btn-icon-plain" aria-label={`Edit ${company.name}`}>
          <Pencil size={20} />
        </Link>
        <DeleteCompanyButton company={{ id: company.id, name: company.name }} className="btn-icon-plain text-red-700 dark:text-red-400" aria-label={`Delete ${company.name}`}>
          <Trash2 size={20} />
        </DeleteCompanyButton>
      </div>
    </div>
  )
}
