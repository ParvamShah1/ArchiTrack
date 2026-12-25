'use client'

import { deleteCompany } from '@/app/actions/companies'
import { Pencil, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export default function CompanyCard({ company, slug }) {
  const router = useRouter()

  async function handleDelete() {
    if (!confirm(`Delete "${company.name}"? All its stock items are deleted too.`)) {
      return
    }

    const result = await deleteCompany(company.id)

    if (result.error) {
      alert('Could not delete the company: ' + result.error)
    } else {
      router.refresh()
    }
  }

  return (
    <div className="row">
      <div className="flex-1 min-w-0 flex flex-col gap-px">
        <span className="row-title">{company.name}</span>
        <span className="row-sub">
          {company.show_name_on_items === false ? 'Name hidden on items' : 'Name shown on items'}
        </span>
      </div>
      <Link
        href={`/dashboard/inventory/${slug}/companies/${company.id}/edit`}
        className="btn-icon-plain"
        aria-label={`Edit ${company.name}`}
      >
        <Pencil size={20} />
      </Link>
      <button
        type="button"
        onClick={handleDelete}
        className="btn-icon-plain text-red-700 dark:text-red-400"
        aria-label={`Delete ${company.name}`}
      >
        <Trash2 size={20} />
      </button>
    </div>
  )
}
