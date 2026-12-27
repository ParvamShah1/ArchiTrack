// The app's sections, grouped under the four work tabs (Sell, Stock, Buy,
// Reports). One list drives the phone tab hubs, the desktop top bar and the
// Home shortcuts, so a section shows in all three or in none.
//
// Plain module (no server imports): used by client and server components.
import { isFeatureEnabled, isWalkinEnabled } from '@/lib/features'

// Same rule as lib/pending-items.js (kept here so this file stays import-light)
const isPendingItemsEnabled = (tenant) => ['purchase_orders', 'inventory', 'challans'].every(k => isFeatureEnabled(tenant, k))

// link: { key, label, hint, href, feature?, features?, permission?, when?(tenant) }
export const NAV_TABS = [
  {
    key: 'sell', label: 'Sell', href: '/dashboard/sell',
    groups: [{
      label: 'Sell',
      links: [
        { key: 'challans', label: 'Challans', hint: 'Delivery challans and walk-in receipts', href: '/dashboard/challans', feature: 'challans', permission: 'challans.view' },
        { key: 'quotations', label: 'Quotations', hint: 'Give prices, then turn them into challans', href: '/dashboard/quotations', feature: 'quotations', permission: 'quotations.view' },
        { key: 'customers', label: 'Customers', hint: 'Balances, ledgers and payments', href: '/dashboard/customers', feature: 'customers', permission: 'customers.view' },
        { key: 'sites', label: 'Sites', hint: 'Laminates chosen, room by room', href: '/dashboard/sites', feature: 'sites', permission: 'sites.view' },
        { key: 'pending', label: 'Pending items', hint: 'Goods still to deliver', href: '/dashboard/challans/pending', feature: 'challans', permission: 'challans.pending', when: isPendingItemsEnabled },
        { key: 'returns', label: 'Goods return', hint: 'Take goods back and give credit', href: '/dashboard/challans/returns', feature: 'challans', permission: 'challans.returns' },
        { key: 'payments', label: 'Payments', hint: 'All money received', href: '/dashboard/payments', feature: 'customers', permission: 'customers.ledger' },
        // Phone only: the computer has it as a tab on the challans page
        { key: 'unsigned', label: 'Not signed', hint: 'Signed copies still to collect', href: '/dashboard/challans?filter=unsigned', feature: 'challans', permission: 'challans.view', when: (tenant) => tenant?.track_signed_challans === true },
      ],
    }],
  },
  {
    key: 'stock', label: 'Stock', href: '/dashboard/stock',
    groups: [
      {
        label: 'Stock',
        links: [
          { key: 'inventory', label: 'Check stock', hint: 'By company, size and thickness', href: '/dashboard/inventory', feature: 'inventory', permission: 'inventory.view' },
          { key: 'stock-alerts', label: 'Low stock', hint: 'Out of stock and running low', href: '/dashboard/inventory/stock-alerts', features: ['inventory', 'stock_alerts'], permission: 'inventory.stock_alerts' },
          { key: 'stock-levels', label: 'Stock levels', hint: 'When to warn you', href: '/dashboard/inventory/stock-levels', features: ['inventory', 'stock_alerts'], permission: 'inventory.stock_alerts' },
          { key: 'item-names', label: 'Item names', hint: 'Bill one item under other names', href: '/dashboard/inventory/item-names', features: ['inventory', 'item_aliases'], permission: 'inventory.item_names' },
          { key: 'setup', label: 'Set up items', hint: 'Codes, stock, levels and supplier', href: '/dashboard/inventory/setup', feature: 'inventory', permission: 'inventory.setup', when: (tenant) => ['item_aliases', 'stock_alerts', 'purchase_orders'].some(k => isFeatureEnabled(tenant, k)) },
        ],
      },
      {
        label: 'Code to Code',
        links: [
          { key: 'code-to-code', label: 'Panels', hint: 'Your numbers and company codes', href: '/dashboard/code-to-code', feature: 'code_to_code', permission: 'code_to_code.view' },
        ],
      },
    ],
  },
  {
    key: 'buy', label: 'Buy', href: '/dashboard/buy',
    groups: [{
      label: 'Buy',
      links: [
        { key: 'purchase-orders', label: 'Purchase orders', hint: 'Order from suppliers, receive goods', href: '/dashboard/purchases/orders', features: ['purchases', 'purchase_orders'], permission: 'purchases.orders' },
        { key: 'purchases', label: 'Purchase bills', hint: 'What you bought', href: '/dashboard/purchases', feature: 'purchases', permission: 'purchases.view' },
        { key: 'creditors', label: 'Creditors', hint: 'Suppliers, price lists and payments', href: '/dashboard/creditors', feature: 'creditors', permission: 'creditors.view' },
        { key: 'suppliers', label: 'Suppliers', hint: 'Who supplies each company', href: '/dashboard/purchases/orders/suppliers', features: ['purchases', 'purchase_orders'], permission: 'purchases.orders' },
      ],
    }],
  },
  {
    key: 'reports', label: 'Reports', href: '/dashboard/reports',
    groups: [{
      label: 'Reports',
      links: [
        { key: 'overview', label: 'Overview', hint: 'Sales, dues, stock and customers', href: '/dashboard/reports/overview', permission: 'dashboard.view' },
        { key: 'salespersons', label: 'Salespersons', hint: 'Sales, collections and dues', href: '/dashboard/salespersons', feature: 'salespersons', permission: 'salespersons.view' },
      ],
    }],
  },
]

function linkVisible(link, tenant, permissions) {
  if (link.permission && !permissions?.[link.permission]) return false
  const features = link.features || (link.feature ? [link.feature] : [])
  if (!features.every(k => isFeatureEnabled(tenant, k))) return false
  if (link.when && !link.when(tenant)) return false
  return true
}

/**
 * The tabs this member may open, each with only the links they may see
 * (per-staff access + sections the super admin switched on/off).
 * `tenant` needs disabled_features and enabled_features.
 */
export function visibleNav(tenant, permissions) {
  return NAV_TABS
    .map(tab => ({
      ...tab,
      groups: tab.groups
        .map(g => ({ ...g, links: g.links.filter(l => linkVisible(l, tenant, permissions)) }))
        .filter(g => g.links.length > 0),
    }))
    .filter(tab => tab.groups.length > 0)
    .map(tab => ({ ...tab, links: tab.groups.flatMap(g => g.links), first: tab.groups[0].links[0].href }))
}

/** Quick actions for Home: the things people start many times a day. */
export function quickActions(tenant, permissions) {
  const on = (k) => isFeatureEnabled(tenant, k)
  const actions = []
  if (on('challans') && permissions?.['challans.create']) {
    actions.push({ key: 'challan', label: 'New challan', href: '/dashboard/challans/create' })
    if (isWalkinEnabled(tenant)) actions.push({ key: 'walkin', label: 'Walk-in receipt', href: '/dashboard/challans/create?walkin=true' })
  }
  if (on('quotations') && permissions?.['quotations.create']) {
    actions.push({ key: 'quotation', label: 'New quotation', href: '/dashboard/quotations/create' })
  }
  if (on('customers') && permissions?.['customers.payments']) {
    actions.push({ key: 'payment', label: 'Take payment', href: '/dashboard/customers' })
  }
  return actions
}

/** The "New" menu in the computer's top bar. */
export function newLinks(tenant, permissions) {
  const may = (feature, permission) => [].concat(feature).every(k => isFeatureEnabled(tenant, k)) && !!permissions?.[permission]
  return [
    may('challans', 'challans.create') && { key: 'challans', label: 'Challan', href: '/dashboard/challans/create' },
    may('challans', 'challans.create') && isWalkinEnabled(tenant) && { key: 'walkin', label: 'Walk-in receipt', href: '/dashboard/challans/create?walkin=true' },
    may('quotations', 'quotations.create') && { key: 'quotations', label: 'Quotation', href: '/dashboard/quotations/create' },
    may('customers', 'customers.payments') && { key: 'payments', label: 'Payment received', href: '/dashboard/customers' },
    may('customers', 'customers.create') && { key: 'customers', label: 'Customer', href: '/dashboard/customers/new' },
    may('sites', 'sites.create') && { key: 'sites', label: 'Site', href: '/dashboard/sites/new' },
    may(['purchases', 'purchase_orders'], 'purchases.orders') && { key: 'purchase-orders', label: 'Purchase order', href: '/dashboard/purchases/orders' },
    may('purchases', 'purchases.create') && { key: 'purchases', label: 'Purchase bill', href: '/dashboard/purchases/create' },
  ].filter(Boolean)
}

// Longest prefix wins, so /dashboard/purchases/orders/suppliers is "suppliers"
const ALL_LINKS = NAV_TABS.flatMap(t => t.groups.flatMap(g => g.links.map(l => ({ ...l, tab: t.key }))))
  .sort((a, b) => b.href.length - a.href.length)

/** { tab, link } for a pathname; tab is null on Home, Settings and Account. */
export function locate(pathname) {
  const hub = NAV_TABS.find(t => pathname === t.href)
  if (hub) return { tab: hub.key, link: null }
  const hit = ALL_LINKS.find(l => pathname === l.href || pathname.startsWith(l.href + '/'))
  return hit ? { tab: hit.tab, link: hit.key } : { tab: null, link: null }
}
