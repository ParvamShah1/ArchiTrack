import { getNav, getPhoneGroups } from '@/lib/nav-server'
import { getUserRole } from '@/app/actions/auth'
import { getStockAlerts } from '@/app/actions/stock-levels'
import { getPendingCount } from '@/app/actions/pending-items'
import { getPendingDeliveries } from '@/app/actions/purchase-orders'
import { getUnsignedCount } from '@/app/actions/dashboard'
import { isFeatureEnabled } from '@/lib/features'
import ScreenHeader from '@/components/ui/screen-header'
import { TileCard, Tile, NAV_ICONS, SETTINGS_ICONS, AccountIcon, SearchButton, canSearchShop } from '@/components/ui/hub'

// All options: every section this member may open, as icons in groups.
// Opened from the button at the top of the phone Home.
export default async function AllOptionsPage() {
  const [{ tenant, permissions, tabs }, role] = await Promise.all([getNav(), getUserRole()])
  const has = (key) => tabs.some(t => t.links.some(l => l.key === key))
  const badges = {
    pending: has('pending') ? getPendingCount() : null,
    unsigned: has('unsigned') ? getUnsignedCount() : null,
    'stock-alerts': has('stock-alerts') ? getStockAlerts().then(a => (a ? a.out.length + a.low.length : 0)) : null,
    'purchase-orders': has('purchase-orders') ? getPendingDeliveries().then(d => d?.length || 0) : null,
  }
  const groups = (await Promise.all(tabs.map(t => getPhoneGroups(t, tenant, permissions)))).flat()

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
    <div className="max-w-3xl">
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
