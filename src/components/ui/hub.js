import { Suspense } from 'react'
import Link from 'next/link'
import { ChevronRight, Plus } from 'lucide-react'

// The design's own icons, drawn from its path data (24px grid, round line ends)
function drawn(d) {
  return function DrawnIcon({ size = 24, strokeWidth = 1.8, className }) {
    return (
      <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d={d} />
      </svg>
    )
  }
}

export const HomeIcon = drawn('M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z')
export const DocIcon = drawn('M6 3h9l4 4v14H6zM9.5 12h6M9.5 16h4')
export const ReceiptIcon = drawn('M6 3h12v18l-3-2-3 2-3-2-3 2zM9.5 8h5M9.5 12h5')
export const PrinterIcon = drawn('M7 8V3.5h10V8M7 17H4V8h16v9h-3M7 14h10v6.5H7z')
export const RupeeIcon = drawn('M7 5h10M7 9h10M7 5h3.5a4 4 0 0 1 0 8H7l7 6.5')
export const LayersIcon = drawn('M12 4l9 4.5-9 4.5-9-4.5zM3 12.5l9 4.5 9-4.5M3 16.5l9 4.5 9-4.5')
export const TruckIcon = drawn('M3 6h11v10H3zM14 10h4l3 3v3h-7M5.5 17.5a2 2 0 1 0 4 0a2 2 0 1 0-4 0M15.5 17.5a2 2 0 1 0 4 0a2 2 0 1 0-4 0')
export const BarsIcon = drawn('M5 20v-7M12 20V5M19 20v-10')
export const AccountIcon = drawn('M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0')
export const SearchIcon = drawn('M4.5 11a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M16 16l4.5 4.5')
const PersonCardIcon = drawn('M5 4h14v17H5zM9 4V2.5h6V4M9.5 11a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M8.5 18c.5-2 1.8-3 3.5-3s3 1 3.5 3')

// One icon per section (keys from lib/nav.js)
export const NAV_ICONS = {
  challans: DocIcon,
  quotations: ReceiptIcon,
  customers: drawn('M4.5 20.5c.6-4 3.6-6 7.5-6s6.9 2 7.5 6M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0'),
  sites: drawn('M5 21V4h9v17M14 10h5v11M3 21h18M8 8h3M8 12h3M8 16h3'),
  pending: drawn('M12 7.5V12l3 2M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0'),
  returns: drawn('M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2'),
  payments: RupeeIcon,
  unsigned: drawn('M3 20h18M4 15c3-1 5.500-9 8-9 2 0-2.500 8-1 8s2-3 3.500-3 .5 2.500 2 2.500 1.500-1 2.500-1'),
  inventory: LayersIcon,
  'stock-alerts': drawn('M12 4l9 16H3zM12 10v4M12 17v.2'),
  'stock-levels': drawn('M6 17V11a6 6 0 0 1 12 0v6l1.5 1.5h-15zM10 21h4'),
  'item-names': drawn('M4 4h8l8 8-8 8-8-8zM8.5 8.5v.1'),
  setup: drawn('M4 4h16v16H4zM4 9.5h16M4 15h16M10 4v16'),
  'code-to-code': drawn('M4 4h7v16H4zM13 4h7v7h-7zM13 13h7v7h-7z'),
  'purchase-orders': TruckIcon,
  purchases: ReceiptIcon,
  creditors: drawn('M4 7h16v12H4zM4 7l11-3v3M15.5 13h1'),
  suppliers: drawn('M9 6h11M9 12h11M9 18h11M4.5 6h.1M4.5 12h.1M4.5 18h.1'),
  overview: drawn('M4 4h7v8H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 14h7v6H4z'),
  salespersons: PersonCardIcon,
  // Screens inside a section (All options)
  transfers: drawn('M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4'),
  companies: drawn('M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9'),
  'panel-order': drawn('M4 5h16v11h-9l-4.5 4v-4H4z'),
  'panel-history': drawn('M12 7.5V12l3 2M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0'),
  'panel-import': drawn('M12 15V4M8 8l4-4 4 4M4 16v4h16v-4'),
  'sales-report': BarsIcon,
  'panel-demand': drawn('M12 3.5V12h8.5A8.5 8.5 0 1 1 12 3.5zM15.5 3.9a8.5 8.5 0 0 1 4.7 4.7h-4.7z'),
}

// Settings categories (keys from settings-shell.js, opened with ?tab=)
export const SETTINGS_ICONS = {
  business: drawn('M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-5h4v5'),
  team: drawn('M5 9a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M2.5 20c.4-3.5 2.7-5.5 6-5.5s5.6 2 6 5.5M15 5.8a3.5 3.5 0 0 1 0 6.5M17.5 15c2.3.6 3.7 2.3 4 5'),
  documents: PrinterIcon,
  inventory: drawn('M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l2.5 2.5M13 6l2 2'),
  warehouses: drawn('M3 21V9l9-5 9 5v12M7 21v-8h10v8M7 17h10'),
  appearance: drawn('M12 3.5a8.5 8.5 0 1 0 0 17c2 0 1.5-2 1-3s0-2.5 2-2.5h2.5c2 0 3-1.5 3-3 0-5-4-8.5-8.5-8.5zM8 10v.1M12 7.5v.1M16 10v.1'),
  salespersons: PersonCardIcon,
}

/** Search covers customers and challans, so it shows when either is open to the member. */
export const canSearchShop = (tabs) => tabs.some(t => t.links.some(l => l.key === 'challans' || l.key === 'customers'))

/** The search button at the top right of a screen. */
export function SearchButton() {
  return (
    <Link href="/dashboard/search" prefetch={false} aria-label="Search everything" className="btn-icon">
      <SearchIcon size={22} />
    </Link>
  )
}

/** White card holding a list of rows, as in the design's section lists. */
export function ListCard({ children, className = '' }) {
  return (
    <div className={`list-card ${className}`}>
      {children}
    </div>
  )
}

/**
 * A row that opens something: title, a line under it, an optional figure on
 * the right. `due` shows the line under the figure in red; tone="warn" in amber.
 */
export function RowLink({ href, title, hint, value, valueHint, badge, due = false, tone = due ? 'bad' : '' }) {
  return (
    <Link href={href} prefetch={false} className="flex items-center gap-3 min-h-[64px] max-md:min-h-[54px] py-[9px] leading-[1.35] hover:opacity-80 transition-opacity">
      <span className="flex-1 min-w-0 flex flex-col gap-px">
        <span className="text-[17px] max-md:text-[15px] font-semibold leading-tight break-words">{title}</span>
        {hint && <span className="text-[15px] max-md:text-[13px] text-neutral-600 dark:text-neutral-400">{hint}</span>}
      </span>
      {(value || valueHint) && (
        <span className="shrink-0 max-w-[46%] flex flex-col items-end text-right tabular-nums">
          {value && <span className="text-[17px] max-md:text-[15px] font-semibold">{value}</span>}
          {valueHint && <span className={`text-[15px] max-md:text-[13px] ${tone ? `status-${tone}` : 'font-semibold text-neutral-600 dark:text-neutral-400'}`}>{valueHint}</span>}
        </span>
      )}
      {badge != null && badge !== 0 && (
        <span className="shrink-0 text-[17px] max-md:text-[15px] font-semibold tabular-nums">{badge}</span>
      )}
      <ChevronRight size={20} className="hidden md:block shrink-0 text-neutral-600 dark:text-neutral-400" />
    </Link>
  )
}

/** A white card of icons, four to a row (tab pages and All options). */
export function TileCard({ title, children }) {
  return (
    <section className="flex flex-col gap-[11px] px-2.5 pt-4 pb-3.5 rounded-[16px] bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
      {title && <h2 className="px-2 text-[15px] font-semibold leading-[1.35]">{title}</h2>}
      <div className="grid grid-cols-4 gap-y-4">{children}</div>
    </section>
  )
}

/** One icon. `badge` is a count or a promise of one, so the icons never wait for it. */
export function Tile({ href, label, icon: Icon, badge }) {
  return (
    <Link href={href} prefetch={false} className="relative flex flex-col items-center gap-[7px] px-0.5 text-xs font-medium leading-[1.2] text-center">
      <span className="grid place-items-center w-[46px] h-[46px] rounded-[14px] bg-[color-mix(in_srgb,var(--color-brand)_40%,#FAF7FE)] text-[#131315] dark:bg-[color-mix(in_srgb,var(--color-brand)_18%,transparent)] dark:text-neutral-50">
        {Icon && <Icon size={22} strokeWidth={1.7} />}
      </span>
      {badge != null && <Suspense fallback={null}><Badge of={badge} /></Suspense>}
      {label}
    </Link>
  )
}

async function Badge({ of }) {
  const count = await of
  if (!(count > 0)) return null
  return <span className="absolute -top-[5px] left-1/2 ml-[13px] grid place-items-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#B42318] text-white text-xs font-semibold tabular-nums">{count}</span>
}

/**
 * A tab's page on a phone: title with search and one small button, its
 * sections as icons, then `children` (the tab's latest work). `groups` comes
 * from getPhoneGroups() so it holds only what this member may open.
 */
export function Hub({ title, groups, action, badges = {}, search = false, children }) {
  return (
    <div className="max-w-3xl flex flex-col gap-[11px]">
      <header className="page-top flex items-center min-h-[44px]">
        <h1 className="page-title flex-1 min-w-0">{title}</h1>
        {search && <SearchButton />}
        {action && (
          <Link href={action.href} prefetch={false} aria-label={action.about} className="btn btn-primary">
            <Plus size={18} /> {action.label}
          </Link>
        )}
      </header>
      <TileCard>
        {groups.flatMap(g => g.links).map(l => <Tile key={l.key} href={l.href} label={l.label} icon={NAV_ICONS[l.key]} badge={badges[l.key]} />)}
      </TileCard>
      {children}
    </div>
  )
}

/** A list under the icons, shown as soon as it has loaded. */
export function HubList({ title, children }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="section-title">{title}</h2>
      {children}
    </section>
  )
}

export function HubListLoading({ title, rows = 3 }) {
  return (
    <HubList title={title}>
      <div className="list-card animate-pulse" role="status" aria-label="Loading">
        {Array.from({ length: rows }, (_, i) => <div key={i} className="row"><span className="w-40 h-4 rounded bg-neutral-100 dark:bg-neutral-800" /></div>)}
      </div>
    </HubList>
  )
}
