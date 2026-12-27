import Link from 'next/link'
import { getNav } from '@/lib/nav-server'
import { getUserRole } from '@/app/actions/auth'
import { getStockAlerts } from '@/app/actions/stock-levels'
import { getPendingCount } from '@/app/actions/pending-items'
import { getPendingDeliveries } from '@/app/actions/purchase-orders'
import { getUnsignedCount } from '@/app/actions/dashboard'
import { getWarehouses } from '@/app/actions/warehouses'
import { getProductTypes } from '@/app/actions/product-types'
import { isFeatureEnabled } from '@/lib/features'
import ScreenHeader from '@/components/ui/screen-header'
import { NAV_ICONS, SETTINGS_ICONS, AccountIcon, SearchButton, canSearchShop } from '@/components/ui/hub'
import { salesReportOn, panelDemandOn } from '../reports/overview/sections'

// All options: every section this member may open, as icons in groups.
// Opened from the button at the top of the phone Home.
export default async function AllOptionsPage() {
  const [{ tenant, permissions, tabs }, role] = await Promise.all([getNav(), getUserRole()])
  const has = (key) => tabs.some(t => t.links.some(l => l.key === key))
  const stockOn = has('inventory')

  const [alerts, pendingCount, deliveries, unsigned, warehouses, types] = await Promise.all([
    has('stock-alerts') ? getStockAlerts() : null,
    has('pending') ? getPendingCount() : 0,
    has('purchase-orders') ? getPendingDeliveries() : null,
    has('unsigned') ? getUnsignedCount() : 0,
    stockOn ? getWarehouses() : [],
    stockOn && permissions['inventory.edit'] ? getProductTypes() : [],
  ])
  const badges = {
    pending: pendingCount,
    unsigned,
    'stock-alerts': alerts ? alerts.out.length + alerts.low.length : 0,
    'purchase-orders': deliveries?.length || 0,
  }

  // Screens that sit inside another section get their own icon here
  const withExtras = (l) => {
    if (l.key === 'inventory' && warehouses.length > 1) return [l, { key: 'transfers', label: 'Move stock', href: '/dashboard/inventory/transfers' }]
    if (l.key === 'code-to-code') return [
      l,
      { key: 'panel-order', label: 'Order panels', href: '/dashboard/code-to-code?view=order' },
      { key: 'panel-history', label: 'Order history', href: '/dashboard/code-to-code?view=history' },
    ]
    if (l.key === 'overview' && salesReportOn(tenant, permissions)) return [l, { key: 'sales-report', label: 'Sales report', href: '/dashboard/reports/overview/sales' }]
    return [l]
  }
  const groups = tabs.flatMap(t => t.groups).map(g => ({ ...g, links: g.links.flatMap(withExtras) }))
  const stock = groups.find(g => g.links.some(l => l.key === 'inventory'))
  if (stock && types.length > 0) stock.links.push({ key: 'companies', label: 'Companies', href: `/dashboard/inventory/${types[0].slug}/companies` })
  const reports = groups.find(g => g.links.some(l => l.key === 'overview'))
  if (reports && panelDemandOn(tenant, permissions)) reports.links.push({ key: 'panel-demand', label: 'Panel demand', href: '/dashboard/reports/overview/panels' })

  // Code to Code comes after Buy, then Reports
  const isCode = (g) => g.links.some(l => l.key === 'code-to-code')
  const isReport = (g) => g.links.some(l => l.key === 'overview' || l.key === 'salespersons')
  const ordered = [...groups.filter(g => !isCode(g) && !isReport(g)), ...groups.filter(isCode), ...groups.filter(isReport)]

  // Settings categories (same conditions as the Settings page)
  const settings = role !== 'owner' ? [] : [
    { key: 'business', label: 'Business' },
    { key: 'team', label: 'Team' },
    { key: 'documents', label: 'Bill printing' },
    isFeatureEnabled(tenant, 'inventory') && { key: 'inventory', label: 'Sizes' },
    isFeatureEnabled(tenant, 'inventory') && { key: 'warehouses', label: 'Warehouses' },
    { key: 'appearance', label: 'Colour' },
    isFeatureEnabled(tenant, 'salespersons') && { key: 'salespersons', label: 'Staff names' },
  ].filter(Boolean)

  return (
    <div className="max-w-3xl max-md:-mx-1 max-md:mt-[calc(8px+env(safe-area-inset-top)-max(1.5rem,env(safe-area-inset-top)))] max-md:[&>header]:mb-[11px] max-md:[&>header]:min-h-[44px] max-md:[&_h1]:text-xl max-md:[&_.btn-icon]:w-10 max-md:[&_.btn-icon]:h-10">
      <ScreenHeader back="/dashboard" backLabel="Back to Home" title="All options">
        {canSearchShop(tabs) && <SearchButton />}
      </ScreenHeader>
      <div className="flex flex-col gap-[11px]">
        {ordered.map(g => (
          <TileCard key={g.label} title={g.label}>
            {g.links.map(l => <Tile key={l.key} href={l.href} label={l.label} icon={NAV_ICONS[l.key]} badge={badges[l.key]} />)}
          </TileCard>
        ))}
        <TileCard title="Settings">
          {settings.map(s => <Tile key={s.key} href={`/dashboard/settings?tab=${s.key}`} label={s.label} icon={SETTINGS_ICONS[s.key]} />)}
          <Tile href="/dashboard/account" label="Account" icon={AccountIcon} />
        </TileCard>
      </div>
    </div>
  )
}

function TileCard({ title, children }) {
  return (
    <section className="flex flex-col gap-[11px] px-2.5 pt-4 pb-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
      <h2 className="px-2 text-[15px] font-semibold leading-[1.35]">{title}</h2>
      <div className="grid grid-cols-4 gap-y-4">{children}</div>
    </section>
  )
}

function Tile({ href, label, icon: Icon, badge }) {
  return (
    <Link href={href} prefetch={false} className="relative flex flex-col items-center gap-[7px] px-0.5 text-xs font-medium leading-[1.2] text-center">
      <span className="grid place-items-center w-[46px] h-[46px] rounded-[14px] bg-[color-mix(in_srgb,var(--color-brand)_40%,#FAF7FE)] text-[#131315] dark:bg-[color-mix(in_srgb,var(--color-brand)_18%,transparent)] dark:text-neutral-50">
        {Icon && <Icon size={22} strokeWidth={1.7} />}
      </span>
      {badge > 0 && (
        <span className="absolute -top-[5px] left-1/2 ml-[13px] grid place-items-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#B42318] text-white text-xs font-semibold tabular-nums">{badge}</span>
      )}
      {label}
    </Link>
  )
}
