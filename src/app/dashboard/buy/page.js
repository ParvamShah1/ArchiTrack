import { redirect } from 'next/navigation'
import { getNav } from '@/lib/nav-server'
import { Hub } from '@/components/ui/hub'

// The Buy tab: its sections, filtered to what this member may open.
export default async function BuyHubPage() {
  const { tabs } = await getNav()
  const tab = tabs.find(x => x.key === 'buy')
  if (!tab) redirect('/dashboard')
  const action = tab.links.some(l => l.key === 'purchase-orders') ? { label: 'Purchase orders', href: '/dashboard/purchases/orders' } : null
  return <Hub tab={tab} action={action} />
}
