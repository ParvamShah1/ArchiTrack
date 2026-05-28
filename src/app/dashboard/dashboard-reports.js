import { getProductTypes, getCompanies, getBoardGrades, getBoardCompanies } from '@/app/actions/reports'
import SalesReports from './sales-reports'

// Streamed asynchronously from the main dashboard page via <Suspense>.
// Lets the stat cards + chart paint immediately while these four lookups resolve.
export default async function DashboardReports() {
  const [productTypes, companies, boardGrades, boardCompanies] = await Promise.all([
    getProductTypes(),
    getCompanies(),
    getBoardGrades(),
    getBoardCompanies(),
  ])

  return (
    <div className="mt-12 sm:mt-14 pb-8">
      <div className="mb-5 sm:mb-6">
        <h2 className="text-lg sm:text-xl font-semibold text-neutral-900 dark:text-white">Detailed Reports</h2>
        <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">Drill into sales by product type, company or specific item.</p>
      </div>
      <SalesReports
        productTypes={productTypes.data || []}
        companies={companies.data || []}
        boardGrades={boardGrades.data || []}
        boardCompanies={boardCompanies.data || []}
      />
    </div>
  )
}

export function DashboardReportsSkeleton() {
  return (
    <div className="mt-12 sm:mt-14 pb-8">
      <div className="mb-5 sm:mb-6">
        <div className="h-7 w-40 bg-neutral-200 dark:bg-neutral-700 rounded animate-pulse" />
        <div className="h-4 w-72 bg-neutral-100 dark:bg-neutral-800 rounded mt-2 animate-pulse" />
      </div>
      <div className="rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] p-6">
        <div className="space-y-3">
          <div className="h-10 w-full bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
          <div className="h-32 w-full bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
        </div>
      </div>
    </div>
  )
}
