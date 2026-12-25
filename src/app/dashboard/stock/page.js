import { redirect } from 'next/navigation'
import { getNav } from '@/lib/nav-server'
import { Hub } from '@/components/ui/hub'

// The Stock tab: its sections, filtered to what this member may open.
export default async function StockHubPage() {
  const { tabs } = await getNav()
  const tab = tabs.find(x => x.key === 'stock')
  if (!tab) redirect('/dashboard')
  const action = tab.links.some(l => l.key === 'inventory') ? { label: 'Check stock', href: '/dashboard/inventory' } : null
  return <Hub tab={tab} action={action} />
}
