import Link from 'next/link'
import {
  ChevronRight, Undo2, IndianRupee, FileText, FileSpreadsheet, Users, Building2, PackageOpen, Layers, AlertTriangle,
  SlidersHorizontal, Tags, ListChecks, Code2, ClipboardList, Receipt, Wallet, Truck, BarChart3, UserCheck,
} from 'lucide-react'

// One icon per section (keys from lib/nav.js)
export const NAV_ICONS = {
  challans: FileText, quotations: FileSpreadsheet, customers: Users, sites: Building2, pending: PackageOpen, returns: Undo2, payments: IndianRupee,
  inventory: Layers, 'stock-alerts': AlertTriangle, 'stock-levels': SlidersHorizontal, 'item-names': Tags, setup: ListChecks,
  'code-to-code': Code2, 'purchase-orders': ClipboardList, purchases: Receipt, creditors: Wallet, suppliers: Truck,
  overview: BarChart3, salespersons: UserCheck,
}

/** White card holding a list of rows, as in the design's section lists. */
export function ListCard({ children, className = '' }) {
  return (
    <div className={`flex flex-col rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 px-4 divide-y divide-neutral-100 dark:divide-neutral-800 ${className}`}>
      {children}
    </div>
  )
}

/** A row that opens something: title, a line under it, an optional figure on the right. */
export function RowLink({ href, title, hint, value, valueHint, badge }) {
  return (
    <Link href={href} prefetch={false} className="flex items-center gap-3 min-h-[64px] py-2.5 -mx-1 px-1 rounded-lg hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
      <span className="flex-1 min-w-0 flex flex-col gap-px">
        <span className="text-[17px] font-semibold leading-tight break-words">{title}</span>
        {hint && <span className="text-[15px] text-neutral-600 dark:text-neutral-400">{hint}</span>}
      </span>
      {(value || valueHint) && (
        <span className="shrink-0 max-w-[46%] flex flex-col items-end text-right tabular-nums">
          {value && <span className="text-[17px] font-semibold">{value}</span>}
          {valueHint && <span className="text-[15px] font-semibold text-neutral-600 dark:text-neutral-400">{valueHint}</span>}
        </span>
      )}
      {badge != null && badge !== 0 && (
        <span className="shrink-0 grid place-items-center min-w-[28px] h-7 px-2 rounded-full bg-brand text-brand-contrast text-sm font-semibold tabular-nums">{badge}</span>
      )}
      <ChevronRight size={20} className="shrink-0 text-neutral-600 dark:text-neutral-400" />
    </Link>
  )
}

/** The page heading used across the redesigned screens. */
export function PageTitle({ title, sub, children }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 mb-5">
      <div className="min-w-0">
        <h1 className="text-2xl md:text-[28px] font-semibold leading-tight tracking-tight break-words">{title}</h1>
        {sub && <p className="text-[15px] text-neutral-600 dark:text-neutral-400">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
    </header>
  )
}

/**
 * A tab's hub: its main action, then its sections. `tab` comes from
 * visibleNav() so it holds only what this member may open.
 */
export function Hub({ tab, action, badges = {}, children }) {
  return (
    <div className="max-w-3xl">
      <PageTitle title={tab.label} />
      {action && (
        <Link href={action.href} prefetch={false} className="flex items-center justify-center w-full md:w-auto md:inline-flex md:px-8 h-14 mb-5 rounded-full bg-brand hover:bg-brand-dark text-brand-contrast text-[19px] font-semibold transition-colors">
          {action.label}
        </Link>
      )}
      {children}
      <div className="flex flex-col gap-5">
        {tab.groups.map(g => (
          <section key={g.label} className="flex flex-col gap-2.5">
            <h2 className="text-base font-medium text-neutral-600 dark:text-neutral-400">{g.label}</h2>
            <ListCard>
              {g.links.map(l => (
                <RowLink key={l.key} href={l.href} title={l.label} hint={l.hint} badge={badges[l.key]} />
              ))}
            </ListCard>
          </section>
        ))}
      </div>
    </div>
  )
}
