import { getProductTypes, getCompanies, getBoardGrades, getBoardCompanies } from '@/app/actions/reports'
import SalesReports from './sales-reports'

// Streamed asynchronously from the main dashboard page via <Suspense>.
// Lets the stat cards + chart paint immediately while these four lookups resolve.
// `heading` is off where the screen itself is titled "Sales report".
export default async function DashboardReports({ heading = true }) {
  const [productTypes, companies, boardGrades, boardCompanies] = await Promise.all([
    getProductTypes(),
    getCompanies(),
    getBoardGrades(),
    getBoardCompanies(),
  ])

  return (
    <section className={`flex flex-col gap-4 ${heading ? 'pt-2' : ''}`}>
      {heading && <h2 className="page-title">Sales report</h2>}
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
      <div className="h-24 rounded-[20px] max-md:rounded-[16px] bg-neutral-100 dark:bg-neutral-800" />
      <div className="h-11 w-full max-w-md rounded-xl bg-neutral-100 dark:bg-neutral-800" />
      <div className="h-56 rounded-2xl max-md:rounded-[16px] bg-neutral-100 dark:bg-neutral-800" />
    </div>
  )
}
