'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  LayoutDashboard, Package, FileText, FileSpreadsheet, Users, Building2,
  Code2, Settings, ChevronsLeft, ChevronsRight, UserCheck,
  Menu, X, Wallet, ShoppingBag, LogOut
} from 'lucide-react'
import ThemeToggle from '@/classic/components/theme-toggle'
import TenantSwitcher from './tenant-switcher'
import { logout } from '@/app/actions/auth'
import { isFeatureEnabled } from '@/lib/features'

const LINKS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, permission: 'dashboard.view' },
  { href: '/dashboard/inventory', label: 'Inventory', icon: Package, feature: 'inventory', permission: 'inventory.view' },
  { href: '/dashboard/quotations', label: 'Quotations', icon: FileSpreadsheet, feature: 'quotations', permission: 'quotations.view' },
  { href: '/dashboard/challans', label: 'Challans', icon: FileText, feature: 'challans', permission: 'challans.view' },
  { href: '/dashboard/customers', label: 'Customers', icon: Users, feature: 'customers', permission: 'customers.view' },
  { href: '/dashboard/sites', label: 'Sites', icon: Building2, feature: 'sites', permission: 'sites.view' },
  { href: '/dashboard/creditors', label: 'Creditors', icon: Wallet, feature: 'creditors', permission: 'creditors.view' },
  { href: '/dashboard/purchases', label: 'Purchases', icon: ShoppingBag, feature: 'purchases', permission: 'purchases.view' },
  { href: '/dashboard/code-to-code', label: 'Code to Code', icon: Code2, feature: 'code_to_code', permission: 'code_to_code.view' },
  { href: '/dashboard/salespersons', label: 'Salespersons', icon: UserCheck, feature: 'salespersons', permission: 'salespersons.view' },
  { href: '/dashboard/settings', label: 'Settings', icon: Settings, ownerOnly: true },
]

const COLLAPSED_KEY = 'architrack-sidebar-collapsed'

export default function Sidebar({ tenantName = 'ArchiTrack', logoUrl, role, permissions = {}, userEmail, userTenants = [], currentTenantId, disabledFeatures = [], enabledFeatures = [] }) {
  // Hide what this member may not see (Settings → Team → Access), owner-only
  // links from staff, and sections the super admin switched off
  const visibleLinks = LINKS.filter(l =>
    (!l.ownerOnly || role === 'owner') &&
    (!l.permission || permissions[l.permission]) &&
    (!l.feature || isFeatureEnabled({ disabled_features: disabledFeatures, enabled_features: enabledFeatures }, l.feature))
  )
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  // Restore collapsed pref after mount (avoid SSR mismatch)
  useEffect(() => {
    try {
      const stored = localStorage.getItem(COLLAPSED_KEY)
      if (stored === '1') setCollapsed(true)
    } catch {}
  }, [])

  function toggleCollapse() {
    const next = !collapsed
    setCollapsed(next)
    try { localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0') } catch {}
  }

  // Close mobile drawer on navigation
  useEffect(() => { setMobileOpen(false) }, [pathname])

  // Lock scroll while mobile drawer is open
  useEffect(() => {
    if (mobileOpen) document.body.style.overflow = 'hidden'
    else document.body.style.overflow = ''
    return () => { document.body.style.overflow = '' }
  }, [mobileOpen])

  const isActive = (href) => {
    if (href === '/dashboard') return pathname === '/dashboard'
    return pathname.startsWith(href)
  }

  // Reusable nav list (used by both desktop sidebar and mobile drawer)
  function NavList({ showLabels }) {
    return (
      <nav className="flex-1 flex flex-col gap-1 px-3">
        {visibleLinks.map(link => {
          const Icon = link.icon
          const active = isActive(link.href)
          return (
            <Link
              key={link.href}
              href={link.href}
              prefetch={false}
              title={!showLabels ? link.label : undefined}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-neutral-100 text-neutral-900 dark:bg-white/[0.06] dark:text-white'
                  : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:text-white dark:hover:bg-white/[0.04]'
              } ${!showLabels ? 'justify-center' : ''}`}
            >
              <Icon size={18} className="flex-shrink-0" />
              {showLabels && <span className="truncate">{link.label}</span>}
            </Link>
          )
        })}
      </nav>
    )
  }

  function Brand({ showLabel }) {
    return (
      <div className={`flex items-center gap-2.5 ${showLabel ? 'px-5' : 'px-3 justify-center'} h-16`}>
        <span className="flex items-center justify-center flex-shrink-0 w-7 h-7 rounded-md bg-neutral-900 p-1 dark:bg-transparent dark:p-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/architrack-mark.png" alt="" className="w-full h-full object-contain" />
        </span>
        {showLabel && (
          <span className="text-base font-semibold tracking-tight text-neutral-900 dark:text-white">
            ArchiTrack
          </span>
        )}
      </div>
    )
  }

  return (
    <>
      {/* Mobile top bar (shown only on small screens) */}
      <div className="md:hidden print:hidden sticky top-0 z-30 flex items-center justify-between h-14 px-4 pt-[env(safe-area-inset-top)] box-content bg-white dark:bg-[#0f0f10] border-b border-neutral-200 dark:border-white/5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex items-center justify-center flex-shrink-0 w-7 h-7 rounded-md bg-neutral-900 p-1 dark:bg-transparent dark:p-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/architrack-mark.png" alt="" className="w-full h-full object-contain" />
          </span>
          <span className="text-sm font-semibold text-neutral-900 dark:text-white truncate">ArchiTrack</span>
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle className="!w-11 !h-11 !border-0 !bg-transparent" />
          <button
            onClick={() => setMobileOpen(true)}
            className="inline-flex items-center justify-center w-11 h-11 rounded-md text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-white/10 transition-colors"
            aria-label="Open menu"
          >
            <Menu size={22} />
          </button>
        </div>
      </div>

      {/* Desktop sidebar */}
      <aside
        className={`hidden md:flex sticky top-0 self-start shrink-0 h-screen flex-col bg-white dark:bg-[#0f0f10] border-r border-neutral-200 dark:border-white/5 transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[68px]' : 'w-60'
        }`}
      >
        <Brand showLabel={!collapsed} />
        <div className="h-px bg-white/5 mx-3" />
        <div className="flex-1 overflow-y-auto py-3">
          <NavList showLabels={!collapsed} />
        </div>
        <div className="px-3 py-3 border-t border-neutral-200 dark:border-white/5">
          <button
            onClick={toggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-full flex items-center justify-center gap-2 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 dark:hover:text-white dark:hover:bg-white/5 rounded-lg py-2 text-sm transition-colors"
          >
            {collapsed ? <ChevronsRight size={16} /> : (<><ChevronsLeft size={16} /> <span className="text-xs">Collapse</span></>)}
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      <div
        className={`md:hidden print:hidden fixed inset-0 z-40 transition-opacity duration-300 ${mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={() => setMobileOpen(false)}
      >
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      </div>
      <aside
        className={`md:hidden print:hidden fixed top-0 bottom-0 left-0 z-40 w-[280px] bg-white dark:bg-[#0f0f10] border-r border-neutral-200 dark:border-white/5 shadow-2xl flex flex-col transition-transform duration-300 ease-out ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between h-14 px-4 pt-[env(safe-area-inset-top)] box-content border-b border-neutral-200 dark:border-white/5">
          <div className="flex items-center gap-2">
            <span className="flex items-center justify-center flex-shrink-0 w-7 h-7 rounded-md bg-neutral-900 p-1 dark:bg-transparent dark:p-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/architrack-mark.png" alt="" className="w-full h-full object-contain" />
            </span>
            <span className="text-sm font-semibold text-neutral-900 dark:text-white">ArchiTrack</span>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="inline-flex items-center justify-center w-9 h-9 rounded-md text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-white/10 transition-colors"
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto py-3">
          <NavList showLabels={true} />
        </div>
        {/* Drawer footer: account + actions (desktop shows these in the top header) */}
        <div className="border-t border-neutral-200 dark:border-white/5 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-3">
          {userEmail && (
            <div className="min-w-0">
              <p className="text-sm text-neutral-900 dark:text-white truncate">{userEmail}</p>
              {role && <p className="text-[10px] uppercase tracking-wider text-neutral-500 font-medium">{role}</p>}
            </div>
          )}
          {userTenants.length > 1 && (
            <TenantSwitcher tenants={userTenants} currentTenantId={currentTenantId} dropUp fullWidth />
          )}
          <a href="/switch-ui?to=new" className="w-full flex items-center justify-center min-h-[44px] px-4 py-2.5 text-sm font-medium rounded-lg bg-brand hover:bg-brand-dark text-brand-contrast transition-colors">
            Switch to new UI
          </a>
          <form action={logout}>
            <button className="w-full flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-medium bg-neutral-100 hover:bg-neutral-200 text-neutral-700 dark:bg-white/5 dark:hover:bg-white/10 dark:text-neutral-200 rounded-lg transition-colors">
              <LogOut size={16} /> Logout
            </button>
          </form>
        </div>
      </aside>
    </>
  )
}
