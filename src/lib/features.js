// Sections the super admin can switch off per business
// (tenants.disabled_features, edited at /admin/tenants/[id]).
//
// Dashboard and Settings are always on. Customers can only be switched off
// once Challans and Sites are off (`requiresOff`): challans, payments and sites
// all belong to customers. With Customers off, quotations are walk-in only.
// With Inventory off, challans and quotations use custom items only (no stock).
//
// Plain module (no 'use server', no server imports) so the sidebar and other
// client components can use it too. Server-side enforcement lives in
// lib/feature-guard.js.

export const FEATURES = [
  { key: 'inventory', label: 'Inventory', href: '/dashboard/inventory', description: 'Stock, companies and warehouses. When off, challans and quotations use custom items only.' },
  { key: 'quotations', label: 'Quotations', href: '/dashboard/quotations', description: 'Quotations and converting them to challans.' },
  { key: 'challans', label: 'Challans', href: '/dashboard/challans', description: 'Challans and walk-in receipts. Customer balances come from challans.' },
  { key: 'sites', label: 'Sites', href: '/dashboard/sites', description: 'Customer sites and laminate tracking.' },
  { key: 'creditors', label: 'Creditors', href: '/dashboard/creditors', description: 'Suppliers, their products and payments to them.' },
  { key: 'purchases', label: 'Purchases', href: '/dashboard/purchases', description: 'Purchase bills from suppliers.' },
  { key: 'code_to_code', label: 'Code to Code', href: '/dashboard/code-to-code', description: 'Panel codes, code orders and the dashboard demand insights.' },
  { key: 'customers', label: 'Customers', href: '/dashboard/customers', description: 'Customers, their payments and ledgers. Quotations become walk-in only.', requiresOff: ['challans', 'sites'] },
]

export const FEATURE_KEYS = FEATURES.map(f => f.key)

// Optional extras that are OFF by default (stored in tenants.enabled_features,
// written server-side only — a DB trigger ignores changes from logged-in users).
//   - no `admin`: the business owner switches it in Settings → Challans &
//     Receipts → Optional features
//   - `admin: true`: only the super admin switches it, at /admin/tenants/[id]
//     (features for particular clients, e.g. wholesale)
export const OPTIONAL_FEATURES = [
  { key: 'salespersons', label: 'Salespersons', href: '/dashboard/salespersons', description: 'Salesperson list, pick-from-list on sites/challans/quotations, and salesperson-wise statistics.' },
  { key: 'item_aliases', label: 'Item names', href: '/dashboard/inventory/item-names', admin: true, group: 'wholesale', description: 'Bill one stock item under different names. The salesperson picks the name on each challan/quotation line; stock stays on the real item.' },
  { key: 'stock_alerts', label: 'Stock alerts', href: '/dashboard/inventory/stock-alerts', admin: true, group: 'wholesale', description: 'Low-stock level per item, with Out of stock and Low stock lists on the dashboard and in Inventory.' },
  { key: 'purchase_orders', label: 'Purchase orders', href: '/dashboard/purchases/orders', admin: true, group: 'wholesale', description: 'Purchase orders to suppliers (creditors), one WhatsApp message per supplier. Receiving goods records the purchase bill and adds the stock; low-stock items can go into draft POs automatically.' },
]

export const ADMIN_OPTIONAL_FEATURES = OPTIONAL_FEATURES.filter(f => f.admin)

/** True when the business has any wholesale feature on (Item names, Stock alerts, Purchase orders). */
export function hasWholesaleFeature(tenant) {
  const on = tenant?.enabled_features
  return Array.isArray(on) && OPTIONAL_FEATURES.some(f => f.group === 'wholesale' && on.includes(f.key))
}

/**
 * Wholesale businesses don't sell over the counter, so walk-in receipts and
 * walk-in quotations are off for any business with a wholesale feature on.
 * With Customers off every quotation is a walk-in, so walk-ins stay allowed
 * there.
 */
export function isWalkinEnabled(tenant) {
  if (!isFeatureEnabled(tenant, 'customers')) return true
  return !hasWholesaleFeature(tenant)
}

export const OPTIONAL_FEATURE_KEYS = OPTIONAL_FEATURES.map(f => f.key)

/**
 * Why `key` can't be switched off given the current off-list, or null if it
 * can. E.g. Customers needs Challans and Sites off first.
 */
export function cannotDisableReason(key, disabled = []) {
  const f = FEATURES.find(f => f.key === key)
  const stillOn = (f?.requiresOff || []).filter(k => !disabled.includes(k))
  if (stillOn.length === 0) return null
  const names = stillOn.map(k => FEATURES.find(x => x.key === k)?.label || k)
  return `Switch off ${names.join(' and ')} first`
}

/**
 * Why `key` can't be switched back on given the current off-list, or null if
 * it can. E.g. Challans can't come back while Customers is off.
 */
export function cannotEnableReason(key, disabled = []) {
  const blocker = FEATURES.find(f => disabled.includes(f.key) && (f.requiresOff || []).includes(key))
  return blocker ? `Switch ${blocker.label} on first` : null
}

// Where staff/viewers land (they can't see the owner dashboard): the first
// section that's on, in this order. null if every section is off.
const LANDING_ORDER = ['challans', 'inventory', 'quotations', 'customers', 'sites', 'creditors', 'purchases', 'code_to_code']

export function staffLandingPath(tenant) {
  const key = LANDING_ORDER.find(k => isFeatureEnabled(tenant, k))
  return key ? FEATURES.find(f => f.key === key).href : null
}

/**
 * Core sections: true unless the super admin switched it off.
 * Optional extras: true only if the super admin switched it on.
 */
export function isFeatureEnabled(tenant, key) {
  if (OPTIONAL_FEATURE_KEYS.includes(key)) {
    const on = tenant?.enabled_features
    return Array.isArray(on) && on.includes(key)
  }
  const off = tenant?.disabled_features
  return !(Array.isArray(off) && off.includes(key))
}
