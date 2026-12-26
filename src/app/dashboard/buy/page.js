import { redirect } from 'next/navigation'
import { getNav } from '@/lib/nav-server'
import { getPendingDeliveries } from '@/app/actions/purchase-orders'
import { Hub, canSearchShop } from '@/components/ui/hub'

// The Buy tab: its sections, filtered to what this member may open.
export default async function BuyHubPage() {
  const { tabs } = await getNav()
  const tab = tabs.find(x => x.key === 'buy')
  if (!tab) redirect('/dashboard')
  const ordersOn = tab.links.some(l => l.key === 'purchase-orders')
  const action = ordersOn ? { label: 'New purchase order', href: '/dashboard/purchases/orders' } : null
  // Orders sent and still waiting for goods
  const waiting = ordersOn ? (await getPendingDeliveries())?.length || 0 : 0
  return <Hub tab={tab} action={action} badges={{ 'purchase-orders': waiting }} search={canSearchShop(tabs)} />
}
