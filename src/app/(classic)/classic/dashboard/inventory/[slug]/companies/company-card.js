'use client'

import { deleteCompany } from '@/app/actions/companies'
import { Edit, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export default function CompanyCard({ company, slug }) {
  const router = useRouter()

  async function handleDelete() {
    if (!confirm(`Are you sure you want to delete "${company.name}"? This will also delete all inventory items for this company.`)) {
      return
    }

    const result = await deleteCompany(company.id)

    if (result.error) {
      alert('Error deleting company: ' + result.error)
    } else {
      router.refresh()
    }
  }

  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 hover:shadow-md transition-shadow">
      <div className="flex justify-between items-start mb-4">
        <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">{company.name}</h3>
        <div className="flex gap-2">
          <Link
            href={`/dashboard/inventory/${slug}/companies/${company.id}/edit`}
            className="p-2.5 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
            aria-label="Edit company"
          >
            <Edit size={18} />
          </Link>
          <button
            onClick={handleDelete}
            className="p-2.5 text-red-600 dark:text-red-400 hover:bg-red-50 rounded-lg transition-colors"
            aria-label="Delete company"
          >
            <Trash2 size={18} />
          </button>
        </div>
      </div>
      {company.show_name_on_items === false && (
        <p className="mb-2 inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-neutral-100 dark:bg-white/10 text-neutral-600 dark:text-neutral-300">
          Name hidden on items
        </p>
      )}
      <p className="text-sm text-neutral-500 dark:text-neutral-400">
        Created {new Date(company.created_at).toLocaleDateString()}
      </p>
    </div>
  )
}
