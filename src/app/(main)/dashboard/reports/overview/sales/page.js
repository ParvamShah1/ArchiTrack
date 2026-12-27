import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getTenant } from '@/lib/tenant'
import { getPermissions } from '@/lib/permission-guard'
import ScreenHeader from '@/components/ui/screen-header'
import DashboardReports, { DashboardReportsSkeleton } from '../../../dashboard-reports'
import PhoneSearch from '../phone-search'
import { salesReportOn } from '../sections'

// Reports → Sales report: the same report the computer shows on the Overview
// page, as its own screen for phones.
export default async function SalesReportPage() {
  const [tenant, permissions] = await Promise.all([getTenant(), getPermissions()])
  if (!salesReportOn(tenant, permissions)) redirect('/dashboard/reports')

  return (
    <div>
      <ScreenHeader back="/dashboard/reports" title="Sales report"><PhoneSearch /></ScreenHeader>
      <Suspense fallback={<DashboardReportsSkeleton />}>
        <DashboardReports heading={false} />
      </Suspense>
    </div>
  )
}
