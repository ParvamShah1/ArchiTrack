// Server helper: the tabs and sections the signed-in member may open.
import { getTenant } from '@/lib/tenant'
import { getPermissions } from '@/lib/permission-guard'
import { visibleNav } from '@/lib/nav'
import { getWarehouses } from '@/app/actions/warehouses'
import { getProductTypes } from '@/app/actions/product-types'
import { salesReportOn, panelDemandOn } from '@/app/(main)/dashboard/reports/overview/sections'

export async function getNav() {
  const [tenant, permissions] = await Promise.all([getTenant(), getPermissions()])
  return { tenant, permissions, tabs: visibleNav(tenant, permissions) }
}

/**
 * The tab's groups for phones, where screens that sit inside another section
 * on a computer (Move stock, Order panels, Sales report…) get their own icon.
 */
export async function getPhoneGroups(tab, tenant, permissions) {
  const stockOn = tab.links.some(l => l.key === 'inventory')
  const [warehouses, types] = await Promise.all([
    stockOn ? getWarehouses() : [],
    stockOn && permissions['inventory.edit'] ? getProductTypes() : [],
  ])
  const extras = {
    inventory: [
      warehouses.length > 1 && { key: 'transfers', label: 'Move stock', href: '/dashboard/inventory/transfers' },
    ],
    'code-to-code': [
      { key: 'panel-order', label: 'Order panels', href: '/dashboard/code-to-code?view=order' },
      { key: 'panel-history', label: 'Order history', href: '/dashboard/code-to-code?view=history' },
      permissions['code_to_code.create'] && { key: 'panel-import', label: 'Import Excel', href: '/dashboard/code-to-code?import=1' },
    ],
    overview: [
      salesReportOn(tenant, permissions) && { key: 'sales-report', label: 'Sales report', href: '/dashboard/reports/overview/sales' },
    ],
  }
  const groups = tab.groups.map(g => ({ ...g, links: g.links.flatMap(l => [l, ...(extras[l.key] || []).filter(Boolean)]) }))
  const stock = groups.find(g => g.links.some(l => l.key === 'inventory'))
  if (stock && types.length > 0) stock.links.push({ key: 'companies', label: 'Companies', href: `/dashboard/inventory/${types[0].slug}/companies` })
  if (tab.key === 'reports' && panelDemandOn(tenant, permissions)) groups[0].links.push({ key: 'panel-demand', label: 'Panel demand', href: '/dashboard/reports/overview/panels' })
  return groups
}
