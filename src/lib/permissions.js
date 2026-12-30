// Per-staff access (Settings → Team → Access).
//
// Every permission has a DEFAULT per role that is exactly what that role could
// do before this existed, so a member with no custom access behaves as before.
// The owner ticks/unticks boxes per member; only the boxes that differ from
// the role's default are stored (tenant_members.permissions, a JSON object
// { "challans.delete": true, ... }). A permission added here later therefore
// falls back to the role default for everyone.
//
//   - owner: always everything, never stored, never editable.
//   - a module's `view` off switches off everything else in that module.
//   - Settings (business info, team, access, challan headers) stay owner-only
//     and are not in this list on purpose.
//
// Pure data + functions: safe to import from client and server code.
// Server-side checks live in lib/permission-guard.js.

const ALL = ['manager', 'staff', 'viewer']
const NOT_VIEWER = ['manager', 'staff']
const MANAGER = ['manager']
const OWNER_ONLY = []

// `roles`: the non-owner roles that have it by default.
// `feature`: only shown/used when that tenant feature is on (lib/features.js).
// `paidModule`: only shown when the business has that paid module (lib/modules.js).
// `col`: view | create | edit | delete go in the grid columns; the rest are
// listed as extra switches under the module.
export const PERMISSION_MODULES = [
  {
    key: 'dashboard', label: 'Dashboard',
    permissions: [
      { key: 'dashboard.view', col: 'view', label: 'See the dashboard', hint: 'Sales figures, charts and reports', roles: OWNER_ONLY },
    ],
  },
  {
    key: 'inventory', label: 'Inventory', feature: 'inventory',
    permissions: [
      { key: 'inventory.view', col: 'view', label: 'See inventory', roles: ALL },
      { key: 'inventory.edit', col: 'edit', label: 'Add and change stock, items and companies', roles: NOT_VIEWER },
      { key: 'inventory.delete', col: 'delete', label: 'Delete items and companies', roles: NOT_VIEWER },
      { key: 'inventory.transfer', label: 'Move stock between warehouses', roles: NOT_VIEWER },
      { key: 'inventory.warehouses', label: 'Add and change warehouses', roles: MANAGER },
      { key: 'inventory.setup', label: 'Set up items', hint: 'The item sheet: codes, stock, levels, names, supplier', roles: MANAGER, wholesale: true },
      { key: 'inventory.item_names', label: 'Manage item names', roles: MANAGER, feature: 'item_aliases' },
      { key: 'inventory.stock_alerts', label: 'See stock alerts and set low-stock levels', roles: MANAGER, feature: 'stock_alerts' },
    ],
  },
  {
    key: 'quotations', label: 'Quotations', feature: 'quotations',
    permissions: [
      { key: 'quotations.view', col: 'view', label: 'See quotations', roles: ALL },
      { key: 'quotations.create', col: 'create', label: 'Make quotations', roles: ALL },
      { key: 'quotations.edit', col: 'edit', label: 'Edit quotations', roles: NOT_VIEWER },
      { key: 'quotations.delete', col: 'delete', label: 'Delete quotations', roles: OWNER_ONLY },
    ],
  },
  {
    key: 'challans', label: 'Challans', feature: 'challans',
    permissions: [
      { key: 'challans.view', col: 'view', label: 'See challans', roles: ALL },
      { key: 'challans.create', col: 'create', label: 'Make challans', hint: 'Also needed to convert a quotation to a challan', roles: ALL },
      { key: 'challans.edit', col: 'edit', label: 'Edit challans', hint: 'Includes marking the signed copy as received', roles: NOT_VIEWER },
      { key: 'challans.delete', col: 'delete', label: 'Delete challans', roles: OWNER_ONLY },
      { key: 'challans.returns', label: 'Record goods returns', roles: NOT_VIEWER },
      { key: 'challans.returns_delete', label: 'Delete goods returns', roles: OWNER_ONLY },
      { key: 'challans.pending', label: 'Add, deliver and cancel pending items', roles: NOT_VIEWER },
    ],
  },
  {
    key: 'customers', label: 'Customers', feature: 'customers',
    permissions: [
      { key: 'customers.view', col: 'view', label: 'See customers', roles: ALL },
      { key: 'customers.create', col: 'create', label: 'Add customers', roles: ALL },
      { key: 'customers.edit', col: 'edit', label: 'Edit customers', roles: NOT_VIEWER },
      { key: 'customers.delete', col: 'delete', label: 'Delete customers', roles: OWNER_ONLY },
      { key: 'customers.ledger', label: 'See balances and the payment ledger', roles: OWNER_ONLY },
      { key: 'customers.payments', label: 'Record payments', hint: 'Needs the ledger', roles: OWNER_ONLY, needs: 'customers.ledger' },
      { key: 'customers.payments_delete', label: 'Delete payments', hint: 'Needs the ledger', roles: OWNER_ONLY, needs: 'customers.ledger' },
    ],
  },
  {
    key: 'sites', label: 'Sites', feature: 'sites',
    permissions: [
      { key: 'sites.view', col: 'view', label: 'See sites', roles: ALL },
      { key: 'sites.create', col: 'create', label: 'Add sites and laminate entries', roles: ALL },
      { key: 'sites.edit', col: 'edit', label: 'Edit sites and laminate entries', roles: NOT_VIEWER },
      { key: 'sites.delete', col: 'delete', label: 'Delete sites and laminate entries', roles: OWNER_ONLY },
    ],
  },
  {
    key: 'creditors', label: 'Creditors', feature: 'creditors',
    permissions: [
      { key: 'creditors.view', col: 'view', label: 'See creditors', roles: ALL },
      { key: 'creditors.create', col: 'create', label: 'Add creditors and their products', roles: ALL },
      { key: 'creditors.edit', col: 'edit', label: 'Edit creditors and their products', roles: NOT_VIEWER },
      { key: 'creditors.delete', col: 'delete', label: 'Delete creditors and their products', roles: OWNER_ONLY },
      { key: 'creditors.ledger', label: 'See balances and the payment ledger', roles: OWNER_ONLY },
      { key: 'creditors.payments', label: 'Record payments', hint: 'Needs the ledger', roles: OWNER_ONLY, needs: 'creditors.ledger' },
      { key: 'creditors.payments_delete', label: 'Delete payments', hint: 'Needs the ledger', roles: OWNER_ONLY, needs: 'creditors.ledger' },
    ],
  },
  {
    key: 'purchases', label: 'Purchases', feature: 'purchases',
    permissions: [
      { key: 'purchases.view', col: 'view', label: 'See purchases', roles: ALL },
      { key: 'purchases.create', col: 'create', label: 'Record purchases', roles: ALL },
      { key: 'purchases.edit', col: 'edit', label: 'Edit purchases', roles: NOT_VIEWER },
      { key: 'purchases.delete', col: 'delete', label: 'Delete purchases', roles: OWNER_ONLY },
      { key: 'purchases.returns', label: 'Return goods to suppliers', hint: 'Takes the goods out of stock', roles: NOT_VIEWER },
      { key: 'purchases.returns_delete', label: 'Delete returns to suppliers', roles: OWNER_ONLY },
      { key: 'purchases.orders', label: 'Purchase orders', hint: 'Make, send and receive purchase orders; set suppliers', roles: MANAGER, feature: 'purchase_orders' },
    ],
  },
  {
    key: 'code_to_code', label: 'Code to Code', feature: 'code_to_code',
    permissions: [
      { key: 'code_to_code.view', col: 'view', label: 'See panels and code orders', roles: ALL },
      { key: 'code_to_code.create', col: 'create', label: 'Add panels and code orders', roles: ALL },
      { key: 'code_to_code.edit', col: 'edit', label: 'Edit panels', roles: ALL },
      { key: 'code_to_code.delete', col: 'delete', label: 'Delete panels and code orders', roles: ALL },
    ],
  },
  {
    key: 'accounting', label: 'Accounting', paidModule: 'accounting',
    permissions: [
      { key: 'accounting.view', col: 'view', label: 'See tax invoices and GST purchase bills', roles: ALL },
      { key: 'accounting.create', col: 'create', label: 'Make tax invoices and enter GST purchase bills', roles: NOT_VIEWER },
      { key: 'accounting.edit', col: 'edit', label: 'Edit tax invoices and GST purchase bills', roles: MANAGER },
      { key: 'accounting.cancel', label: 'Cancel tax invoices and GST purchase bills', roles: OWNER_ONLY },
      { key: 'accounting.ledger', label: 'See receipts, supplier payments and accounting balances', roles: OWNER_ONLY },
      { key: 'accounting.receipts', label: 'Record accounting payments', hint: 'Money received from customers and paid to suppliers', roles: OWNER_ONLY, needs: 'accounting.ledger' },
      { key: 'accounting.receipts_cancel', label: 'Cancel receipts and supplier payments', roles: OWNER_ONLY, needs: 'accounting.ledger' },
      { key: 'accounting.credit_notes', label: 'Make credit notes and debit notes', hint: 'Lower a tax invoice or a GST purchase bill for returned goods or a discount', roles: OWNER_ONLY },
      { key: 'accounting.credit_notes_cancel', label: 'Cancel credit notes and debit notes', roles: OWNER_ONLY },
    ],
  },
  {
    key: 'salespersons', label: 'Salespersons', feature: 'salespersons',
    permissions: [
      { key: 'salespersons.view', col: 'view', label: 'See salesperson statistics', hint: 'Sales, collections and pending payments per salesperson', roles: OWNER_ONLY },
      { key: 'salespersons.manage', col: 'create', label: 'Add a salesperson', hint: 'From the picker on customers, sites, challans and quotations', roles: OWNER_ONLY, independent: true },
    ],
  },
]

export const PERMISSION_COLUMNS = [
  { key: 'view', label: 'View' },
  { key: 'create', label: 'Create' },
  { key: 'edit', label: 'Edit' },
  { key: 'delete', label: 'Delete' },
]

const ALL_PERMISSIONS = PERMISSION_MODULES.flatMap(m => m.permissions.map(p => ({ ...p, module: m.key })))
const BY_KEY = new Map(ALL_PERMISSIONS.map(p => [p.key, p]))
export const PERMISSION_KEYS = ALL_PERMISSIONS.map(p => p.key)

/** What `role` can do with no custom access: exactly the pre-existing rules. */
export function roleDefault(role, key) {
  if (role === 'owner') return true
  const p = BY_KEY.get(key)
  return !!p && p.roles.includes(role)
}

/**
 * Clean a stored/submitted overrides object for `role`: known keys, booleans,
 * and only the ones that differ from the role's default. null when nothing is
 * custom (so the column goes back to NULL).
 */
export function cleanOverrides(role, overrides) {
  if (role === 'owner' || !overrides || typeof overrides !== 'object' || Array.isArray(overrides)) return null
  const out = {}
  for (const key of PERMISSION_KEYS) {
    const v = overrides[key]
    if (typeof v === 'boolean' && v !== roleDefault(role, key)) out[key] = v
  }
  return Object.keys(out).length ? out : null
}

/**
 * The full { key: boolean } map for a member. Owner: everything. No role
 * (not a member): nothing. Otherwise the role default with the member's
 * overrides on top; then a module's view off, or a missing `needs`, switches
 * the dependent permissions off.
 */
export function resolvePermissions(role, overrides) {
  const out = {}
  if (role === 'owner') {
    for (const key of PERMISSION_KEYS) out[key] = true
    return out
  }
  const custom = overrides && typeof overrides === 'object' && !Array.isArray(overrides) ? overrides : {}
  for (const key of PERMISSION_KEYS) {
    out[key] = !!role && (typeof custom[key] === 'boolean' ? custom[key] : roleDefault(role, key))
  }
  for (const m of PERMISSION_MODULES) {
    const view = m.permissions.find(p => p.col === 'view')
    for (const p of m.permissions) {
      if (p === view || p.independent) continue
      if (view && !out[view.key]) out[p.key] = false
      if (p.needs && !out[p.needs]) out[p.key] = false
    }
  }
  return out
}

export function permissionLabel(key) {
  return BY_KEY.get(key)?.label || key
}

/** True when the member's access differs from their role's default. */
export function hasCustomAccess(role, overrides) {
  return cleanOverrides(role, overrides) !== null
}

// Where someone without the dashboard lands: the first section that is on for
// the business AND that they may see. `isOn(featureKey)` says whether a tenant
// feature is on. null when there is nothing they can open.
const LANDING = [
  ['challans', '/dashboard/challans'],
  ['inventory', '/dashboard/inventory'],
  ['quotations', '/dashboard/quotations'],
  ['customers', '/dashboard/customers'],
  ['sites', '/dashboard/sites'],
  ['creditors', '/dashboard/creditors'],
  ['purchases', '/dashboard/purchases'],
  ['code_to_code', '/dashboard/code-to-code'],
  ['salespersons', '/dashboard/salespersons'],
]

export function landingPath(permissions, isOn) {
  const hit = LANDING.find(([key]) => isOn(key) && permissions?.[`${key}.view`])
  return hit ? hit[1] : null
}
