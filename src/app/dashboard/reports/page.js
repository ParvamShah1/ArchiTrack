import { redirect } from 'next/navigation'
import { getNav } from '@/lib/nav-server'
import { Hub } from '@/components/ui/hub'

// The Reports tab: its sections, filtered to what this member may open.
export default async function ReportsHubPage() {
  const { tabs } = await getNav()
  const tab = tabs.find(x => x.key === 'reports')
  if (!tab) redirect('/dashboard')
  const action = null
  return <Hub tab={tab} action={action} />
}
