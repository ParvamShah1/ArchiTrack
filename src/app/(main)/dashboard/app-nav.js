'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Plus, LogOut } from 'lucide-react'
import { HomeIcon, DocIcon, LayersIcon, TruckIcon, BarsIcon, AccountIcon, PrinterIcon, NAV_ICONS } from '@/components/ui/hub'
import ThemeToggle from '@/components/theme-toggle'
import TenantSwitcher from './tenant-switcher'
import { logout } from '@/app/actions/auth'
import { useEscapeKey } from '@/lib/hooks/use-escape-key'
import { visibleNav, newLinks, locate } from '@/lib/nav'

const TAB_ICONS = { sell: DocIcon, stock: LayersIcon, buy: TruckIcon, reports: BarsIcon }

/**
 * App navigation. Desktop: a dark bar with the work tabs (Today, Sell, Stock,
 * Buy, Reports) and, under it, the sections of the open tab. Phone: a bottom
 * tab bar; each tab opens a hub page listing its sections.
 * Tabs and sections follow per-staff access and the business's features.
 */
export default function AppNav({ tenantName = 'ArchiTrack', logoUrl, role, permissions = {}, userEmail, userTenants = [], currentTenantId, disabledFeatures = [], enabledFeatures = [] }) {
  const pathname = usePathname()
  const features = { disabled_features: disabledFeatures, enabled_features: enabledFeatures }
  const tabs = visibleNav(features, permissions)
  const creates = newLinks(features, permissions)
  const here = locate(pathname)
  const onHome = pathname === '/dashboard'
  const activeTab = tabs.find(t => t.key === here.tab)
  // Forms and other one-task screens take the whole phone screen (no tab bar)
  const focused = /\/(create|new|edit|return|setup)(\/|$)/.test(pathname)

  return (
    <>
      {/* Desktop: top bar */}
      <div className="hidden md:block print:hidden sticky top-0 z-30">
        <div className="flex items-center gap-x-4 xl:gap-x-7 h-16 px-6 lg:px-[34px] bg-[#131315] dark:bg-[#2A2A2F]">
          <Link href="/dashboard" prefetch={false} className="flex items-center gap-2.5 h-16 text-base font-semibold text-white shrink-0" aria-label={tenantName}>
            <span className="flex items-center justify-center shrink-0 w-[34px] h-[34px] rounded-[9px] overflow-hidden bg-[#2A2A2F] dark:bg-[#131315]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logoUrl || '/architrack-mark.png'} alt="" className={logoUrl ? 'w-full h-full object-cover' : 'w-5 h-5 object-contain'} />
            </span>
            <span className="hidden lg:block truncate max-w-[140px] xl:max-w-[220px]">{tenantName}</span>
          </Link>
          <nav aria-label="Main" className="flex-1 min-w-0 flex gap-4 lg:gap-6 xl:gap-8 xl:pl-3">
            <TopTab href="/dashboard" active={onHome}>Today</TopTab>
            {tabs.map(t => (
              <TopTab key={t.key} href={t.first} active={here.tab === t.key}>{t.label}</TopTab>
            ))}
          </nav>
          <div className="flex items-center shrink-0 lg:gap-1 h-16">
            {userTenants.length > 1 && <TenantSwitcher tenants={userTenants} currentTenantId={currentTenantId} />}
            <ThemeToggle className="!w-11 !h-11 !rounded-xl !border-0 !bg-transparent !text-[#D6D6DA] hover:!bg-white/10" />
            {role === 'owner' && (
              <Link href="/dashboard/settings" prefetch={false} aria-label="Settings" title="Settings" className={`flex items-center justify-center gap-2 min-w-11 h-11 xl:px-3.5 rounded-xl font-medium hover:bg-white/10 transition-colors ${pathname.startsWith('/dashboard/settings') ? 'text-white bg-white/10' : 'text-[#D6D6DA]'}`}>
                <AccountIcon size={20} /> <span className="hidden xl:inline">Settings</span>
              </Link>
            )}
            <form action={logout}>
              <button aria-label={`Log out ${userEmail || ''}`} title={`Log out ${userEmail || ''}`} className="grid place-items-center w-11 h-11 rounded-xl text-[#D6D6DA] hover:bg-white/10 transition-colors">
                <LogOut size={20} />
              </button>
            </form>
            {creates.length > 0 && <NewMenu links={creates} />}
          </div>
        </div>
        {/* Sections of the open tab */}
        {activeTab && activeTab.links.length > 1 && (
          <nav aria-label={activeTab.label} className="flex gap-[30px] overflow-x-auto [scrollbar-width:none] px-6 lg:px-[34px] bg-white dark:bg-[#131315] border-b border-neutral-200 dark:border-neutral-800">
            {activeTab.links.map(l => {
              const active = here.link === l.key
              return (
                <Link
                  key={l.key}
                  href={l.href}
                  prefetch={false}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center shrink-0 h-[50px] border-y-[3px] border-t-transparent text-base whitespace-nowrap transition-colors ${active
                    ? 'border-b-[#131315] text-neutral-950 font-semibold dark:border-b-brand dark:text-neutral-50'
                    : 'text-neutral-600 dark:text-neutral-400 font-medium border-b-transparent hover:border-b-neutral-300 dark:hover:border-b-neutral-700'}`}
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
        className={`phone-tabs ${focused ? 'hidden' : ''} md:hidden print:hidden fixed left-3 right-3 max-w-[536px] mx-auto bottom-[max(14px,env(safe-area-inset-bottom))] z-30 grid auto-cols-fr grid-flow-col h-[70px] p-[5px] rounded-[35.5px] text-[13px] leading-[1.35] backdrop-blur-xl backdrop-saturate-[1.8] bg-white/[0.62] border border-white/85 shadow-[0_8px_28px_rgba(19,19,21,0.16),0_0_0_1px_rgba(19,19,21,0.06)] dark:bg-[#1D1D20]/70 dark:border-white/10 dark:shadow-[0_8px_28px_rgba(0,0,0,0.5),0_0_0_1px_rgba(255,255,255,0.04)]`}
      >
        <BottomTab href="/dashboard" label="Home" icon={HomeIcon} active={onHome || here.tab === null} />
        {tabs.map(t => (
          <BottomTab key={t.key} href={t.href} label={t.label} icon={TAB_ICONS[t.key]} active={here.tab === t.key} />
        ))}
      </nav>
    </>
  )
}

// "New": everything this member may make, from any page
function NewMenu({ links }) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  useEscapeKey(close, open)
  return (
    <div className="relative ml-1.5">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex items-center gap-2 h-11 pl-3 pr-4 rounded-xl bg-[#303036] hover:bg-[#3A3A40] dark:bg-[#131315] dark:hover:bg-[#1D1D20] text-white font-semibold transition-colors"
      >
        <Plus size={20} /> New
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={close} />
          <nav aria-label="Create new" className="absolute right-0 top-[52px] z-50 w-[230px] flex flex-col p-2 rounded-[14px] bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-lg">
            {links.map(l => {
              const Icon = l.key === 'walkin' ? PrinterIcon : NAV_ICONS[l.key]
              return (
                <Link key={l.key} href={l.href} prefetch={false} onClick={close} className="flex items-center gap-3 h-[46px] px-3.5 rounded-[9px] font-medium text-neutral-950 dark:text-neutral-50 hover:bg-neutral-100 dark:hover:bg-white/10">
                  {Icon && <Icon size={20} />} {l.label}
                </Link>
              )
            })}
          </nav>
        </>
      )}
    </div>
  )
}

function TopTab({ href, active, children }) {
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={active ? 'true' : undefined}
      className={`flex items-center h-16 border-y-[3px] border-t-transparent text-base lg:text-[17px] whitespace-nowrap transition-colors ${active
        ? 'font-semibold text-white border-b-brand'
        : 'font-medium text-[#D6D6DA] border-b-transparent hover:border-b-[#6E6E76]'}`}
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
      className={`flex flex-col items-center justify-center gap-[3px] rounded-[30px] ${active
        ? 'font-semibold text-brand-contrast bg-[color-mix(in_srgb,var(--color-brand)_62%,transparent)] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.7)] dark:bg-brand dark:shadow-none'
        : 'font-medium text-neutral-600 dark:text-neutral-400'}`}
    >
      <span className="grid place-items-center h-[26px]"><Icon size={22} strokeWidth={1.8} /></span>
      {label}
    </Link>
  )
}
