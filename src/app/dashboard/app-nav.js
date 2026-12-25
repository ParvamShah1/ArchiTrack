'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, FileText, Layers, Truck, BarChart3, Settings, Plus, LogOut } from 'lucide-react'
import ThemeToggle from '@/components/theme-toggle'
import TenantSwitcher from './tenant-switcher'
import { logout } from '@/app/actions/auth'
import { visibleNav, locate } from '@/lib/nav'

const TAB_ICONS = { sell: FileText, stock: Layers, buy: Truck, reports: BarChart3 }

/**
 * App navigation. Desktop: a dark bar with the work tabs (Today, Sell, Stock,
 * Buy, Reports) and, under it, the sections of the open tab. Phone: a bottom
 * tab bar; each tab opens a hub page listing its sections.
 * Tabs and sections follow per-staff access and the business's features.
 */
export default function AppNav({ tenantName = 'ArchiTrack', logoUrl, role, permissions = {}, userEmail, userTenants = [], currentTenantId, disabledFeatures = [], enabledFeatures = [], canNewChallan = false }) {
  const pathname = usePathname()
  const tabs = visibleNav({ disabled_features: disabledFeatures, enabled_features: enabledFeatures }, permissions)
  const here = locate(pathname)
  const onHome = pathname === '/dashboard'
  const activeTab = tabs.find(t => t.key === here.tab)
  // Forms and other one-task screens take the whole phone screen (no tab bar)
  const focused = /\/(create|new|edit|return|setup)(\/|$)/.test(pathname)

  return (
    <>
      {/* Desktop: top bar */}
      <div className="hidden md:block print:hidden sticky top-0 z-30">
        <div className="flex flex-wrap items-end gap-x-7 min-h-[70px] px-5 lg:px-8 bg-[#131315] dark:bg-[#2A2A2F]">
          <Link href="/dashboard" prefetch={false} className="flex items-center gap-2.5 h-[70px] text-base font-semibold text-white min-w-0">
            <span className="flex items-center justify-center shrink-0 w-[34px] h-[34px] rounded-[9px] overflow-hidden bg-[#2A2A2F] dark:bg-[#131315]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logoUrl || '/architrack-mark.png'} alt="" className={logoUrl ? 'w-full h-full object-cover' : 'w-5 h-5 object-contain'} />
            </span>
            <span className="truncate max-w-[220px]">{tenantName}</span>
          </Link>
          <nav aria-label="Main" className="flex-1 flex flex-wrap items-end gap-1">
            <TopTab href="/dashboard" active={onHome}>Today</TopTab>
            {tabs.map(t => (
              <TopTab key={t.key} href={t.first} active={here.tab === t.key}>{t.label}</TopTab>
            ))}
          </nav>
          <div className="flex items-center gap-2.5 h-[70px]">
            {userTenants.length > 1 && <TenantSwitcher tenants={userTenants} currentTenantId={currentTenantId} />}
            <ThemeToggle className="!w-[46px] !h-[46px] !border-0 !bg-transparent !text-[#D6D6DA] hover:!bg-white/10" />
            {role === 'owner' && (
              <Link href="/dashboard/settings" prefetch={false} aria-label="Settings" title="Settings" className={`grid place-items-center w-[46px] h-[46px] rounded-full hover:bg-white/10 transition-colors ${pathname.startsWith('/dashboard/settings') ? 'text-white bg-white/10' : 'text-[#D6D6DA]'}`}>
                <Settings size={22} />
              </Link>
            )}
            <form action={logout}>
              <button aria-label={`Log out ${userEmail || ''}`} title={`Log out ${userEmail || ''}`} className="grid place-items-center w-[46px] h-[46px] rounded-full text-[#D6D6DA] hover:bg-white/10 transition-colors">
                <LogOut size={20} />
              </button>
            </form>
            {canNewChallan && (
              <Link href="/dashboard/challans/create" prefetch={false} className="flex items-center gap-2 h-[46px] pl-4 pr-[22px] rounded-full bg-brand text-brand-contrast font-semibold hover:bg-brand-dark transition-colors">
                <Plus size={20} strokeWidth={2.2} /> New challan
              </Link>
            )}
          </div>
        </div>
        {/* Sections of the open tab */}
        {activeTab && activeTab.links.length > 1 && (
          <nav aria-label={activeTab.label} className="flex flex-wrap gap-1 px-5 lg:px-8 py-2 bg-neutral-50/95 dark:bg-[#131315]/95 backdrop-blur border-b border-neutral-100 dark:border-neutral-800">
            {activeTab.links.map(l => {
              const active = here.link === l.key
              return (
                <Link
                  key={l.key}
                  href={l.href}
                  prefetch={false}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center h-10 px-4 rounded-full text-[15px] transition-colors ${active
                    ? 'bg-[#131315] text-white font-semibold dark:bg-neutral-50 dark:text-[#131315]'
                    : 'text-neutral-600 dark:text-neutral-400 font-medium hover:bg-neutral-100 dark:hover:bg-white/5 hover:text-neutral-900 dark:hover:text-white'}`}
                >
                  {l.label}
                </Link>
              )
            })}
          </nav>
        )}
      </div>

      {/* Phone: floating tab bar */}
      <nav
        aria-label="Main"
        className={`${focused ? 'hidden' : ''} md:hidden print:hidden fixed left-3 right-3 bottom-[max(14px,env(safe-area-inset-bottom))] z-30 grid auto-cols-fr grid-flow-col h-[70px] p-[5px] rounded-[35px] text-[13px] backdrop-blur-xl backdrop-saturate-[1.8] bg-white/[0.62] border border-white/85 shadow-[0_8px_28px_rgba(19,19,21,0.16),0_0_0_1px_rgba(19,19,21,0.06)] dark:bg-[#1D1D20]/70 dark:border-white/10 dark:shadow-[0_8px_28px_rgba(0,0,0,0.5),0_0_0_1px_rgba(255,255,255,0.04)]`}
      >
        <BottomTab href="/dashboard" label="Home" icon={Home} active={onHome || here.tab === null} />
        {tabs.map(t => (
          <BottomTab key={t.key} href={t.href} label={t.label} icon={TAB_ICONS[t.key]} active={here.tab === t.key} />
        ))}
      </nav>
    </>
  )
}

function TopTab({ href, active, children }) {
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={active ? 'true' : undefined}
      className={`flex items-center h-[54px] px-[26px] rounded-t-[10px] text-lg transition-colors ${active
        ? 'font-semibold text-[#131315] bg-neutral-50 dark:text-neutral-50 dark:bg-[#131315]'
        : 'font-medium text-[#D6D6DA] hover:text-white'}`}
    >
      {children}
    </Link>
  )
}

function BottomTab({ href, label, icon: Icon, active }) {
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={active ? 'page' : undefined}
      className={`flex flex-col items-center justify-center gap-[3px] rounded-[29px] ${active
        ? 'font-semibold text-brand-contrast bg-[color-mix(in_srgb,var(--color-brand)_62%,transparent)] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.7)] dark:bg-brand dark:shadow-none'
        : 'font-medium text-neutral-600 dark:text-neutral-400'}`}
    >
      <span className="grid place-items-center h-[26px]"><Icon size={22} strokeWidth={1.8} /></span>
      {label}
    </Link>
  )
}
