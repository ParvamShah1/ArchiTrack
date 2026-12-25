import { redirect } from 'next/navigation'
import { getNav } from '@/lib/nav-server'
import { Hub } from '@/components/ui/hub'

// The Sell tab: its sections, filtered to what this member may open.
export default async function SellHubPage() {
  const { tabs, permissions } = await getNav()
  const tab = tabs.find(x => x.key === 'sell')
  if (!tab) redirect('/dashboard')
  const action = tab.links.some(l => l.key === 'challans') && permissions['challans.create'] ? { label: 'New challan', href: '/dashboard/challans/create' } : null
  return <Hub tab={tab} action={action} />
}
