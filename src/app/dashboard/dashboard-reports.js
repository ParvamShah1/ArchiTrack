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
    <section className="flex flex-col gap-2.5 pb-8">
      <h2 className="section-title">Sales report</h2>
      <SalesReports
        productTypes={productTypes.data || []}
        companies={companies.data || []}
        boardGrades={boardGrades.data || []}
        boardCompanies={boardCompanies.data || []}
      />
    </section>
  )
}

export function DashboardReportsSkeleton() {
  return (
    <div className="flex flex-col gap-3 pb-8 animate-pulse">
      <div className="h-5 w-32 rounded bg-neutral-100 dark:bg-neutral-800" />
      <div className="h-24 rounded-[22px] bg-neutral-100 dark:bg-neutral-800" />
      <div className="h-11 w-full max-w-md rounded-full bg-neutral-100 dark:bg-neutral-800" />
      <div className="h-56 rounded-2xl bg-neutral-100 dark:bg-neutral-800" />
    </div>
  )
}
