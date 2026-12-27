import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getTenant } from '@/lib/tenant'
import { getPermissions } from '@/lib/permission-guard'
import ScreenHeader from '@/components/ui/screen-header'
import CodeToCodeInsights, { CodeToCodeInsightsSkeleton } from '../../../code-to-code-insights'
import PhoneSearch from '../phone-search'
import { panelDemandOn } from '../sections'

// Reports → Panel demand: the same figures the computer shows on the Overview
// page, as its own screen for phones.
export default async function PanelDemandPage() {
  const [tenant, permissions] = await Promise.all([getTenant(), getPermissions()])
  if (!panelDemandOn(tenant, permissions)) redirect('/dashboard/reports')

  return (
    <div>
      <ScreenHeader back="/dashboard/reports" title="Panel demand"><PhoneSearch /></ScreenHeader>
      <Suspense fallback={<CodeToCodeInsightsSkeleton />}>
        <CodeToCodeInsights heading={false} />
      </Suspense>
    </div>
  )
}
