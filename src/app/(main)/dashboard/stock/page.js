import { redirect } from 'next/navigation'
import { getNav } from '@/lib/nav-server'
import { getStockAlerts } from '@/app/actions/stock-levels'
import { getWarehouses } from '@/app/actions/warehouses'
import { getProductTypes } from '@/app/actions/product-types'
import { Hub, canSearchShop } from '@/components/ui/hub'

// The Stock tab: its sections, filtered to what this member may open.
export default async function StockHubPage() {
  const { tabs, permissions } = await getNav()
  const tab = tabs.find(x => x.key === 'stock')
  if (!tab) redirect('/dashboard')
  const action = tab.links.some(l => l.key === 'inventory') ? { label: 'Check stock', href: '/dashboard/inventory' } : null
  const [alerts, warehouses, types] = await Promise.all([
    tab.links.some(l => l.key === 'stock-alerts') ? getStockAlerts() : null,
    action ? getWarehouses() : [],
    action && permissions['inventory.edit'] ? getProductTypes() : [],
  ])
  const low = alerts ? alerts.out.length + alerts.low.length : 0

  // Screens that sit inside another section on a computer
  const groups = tab.groups.map(g => ({
    ...g,
    links: g.links.flatMap(l => {
      if (l.key === 'inventory' && warehouses.length > 1) return [l, { key: 'transfers', label: 'Move stock', hint: 'Between warehouses, with history', href: '/dashboard/inventory/transfers' }]
      if (l.key === 'code-to-code') return [
        l,
        { key: 'panel-order', label: 'Order panels', hint: 'Send an order on WhatsApp', href: '/dashboard/code-to-code?view=order' },
        { key: 'panel-history', label: 'Order history', hint: 'Past panel orders', href: '/dashboard/code-to-code?view=history' },
      ]
      return [l]
    }),
  }))
  const stockGroup = groups.find(g => g.links.some(l => l.key === 'inventory'))
  if (stockGroup && types.length > 0 && permissions['inventory.edit']) stockGroup.links.push({ key: 'companies', label: 'Companies', hint: 'Companies for each product', href: `/dashboard/inventory/${types[0].slug}/companies` })

  return <Hub tab={{ ...tab, groups }} action={action} badges={{ 'stock-alerts': low }} search={canSearchShop(tabs)} />
}
