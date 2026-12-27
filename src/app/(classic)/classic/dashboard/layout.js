import { getDashboardContext, logout } from '@/app/actions/auth'
import { resolvePermissions } from '@/lib/permissions'
import { PermissionsProvider } from '@/components/permissions-context'
import { redirect } from 'next/navigation'
import Sidebar from './sidebar'
import NoWheelNumberInputs from '@/components/no-wheel-number-inputs'
import TenantSwitcher from './tenant-switcher'
import { ThemeProvider } from '@/components/theme-provider'
import ThemeToggle from '@/classic/components/theme-toggle'

// Simple hex color darkener/lightener
function adjustColor(hex, amount) {
  hex = hex.replace('#', '')
  const num = parseInt(hex, 16)
  let r = Math.min(255, Math.max(0, (num >> 16) + amount))
  let g = Math.min(255, Math.max(0, ((num >> 8) & 0x00FF) + amount))
  let b = Math.min(255, Math.max(0, (num & 0x0000FF) + amount))
  return `#${(r << 16 | g << 8 | b).toString(16).padStart(6, '0')}`
}

export default async function DashboardLayout({ children }) {
  const ctx = await getDashboardContext()

  if (!ctx?.user) {
    redirect('/login')
  }

  // Deactivated by a super admin. Checked here as well as in middleware because
  // middleware trusts its x-tenant-validated marker for up to 10 minutes, while
  // this layout re-reads the tenant on every dashboard render — so a
  // deactivation takes effect on the very next page load.
  if (ctx.tenant && ctx.tenant.is_active === false) {
    redirect('/account-inactive')
  }

  const { user, role, tenant, userTenants } = ctx
  const permissions = resolvePermissions(role, ctx.permissions)
  const tenantName = tenant?.name || 'ArchiTrack'
  const brandColor = tenant?.brand_color || '#DFFC7F'
  const brandDark = adjustColor(brandColor, -30)
  const brandLight = adjustColor(brandColor, 30)
  const brandTextColor = tenant?.brand_text_color === 'black' ? '#131315' : '#FAFAFA'

  // Brand vars are set on :root (not just the wrapper div) so portaled
  // content — e.g. the Modal component, which renders into document.body —
  // still inherits the tenant brand colors. The <style> tag lives in the
  // dashboard layout, so it only applies on dashboard routes.
  const brandVars = `:root{--color-brand:${brandColor};--color-brand-dark:${brandDark};--color-brand-light:${brandLight};--color-brand-contrast:${brandTextColor};}`

  return (
    <ThemeProvider>
      <style dangerouslySetInnerHTML={{ __html: brandVars }} />
      <div className="min-h-screen bg-neutral-50 dark:bg-[#131315] text-neutral-900 dark:text-neutral-100 flex flex-col md:flex-row transition-colors">
        <NoWheelNumberInputs />
        <Sidebar
          tenantName={tenantName}
          logoUrl={tenant?.logo_url}
          role={role}
          permissions={permissions}
          userEmail={user.email}
          userTenants={userTenants}
          currentTenantId={tenant?.id}
          disabledFeatures={tenant?.disabled_features || []}
          enabledFeatures={tenant?.enabled_features || []}
        />

        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top utility bar (desktop only — mobile has its own bar in Sidebar) */}
          <header className="hidden md:flex sticky top-0 z-20 items-center justify-end gap-3 h-16 px-6 lg:px-8 bg-white/70 dark:bg-[#131315]/70 backdrop-blur-md border-b border-neutral-200 dark:border-white/5 print:hidden transition-colors">
            <div className="text-right mr-2">
              <p className="text-sm text-neutral-900 dark:text-white">{user.email}</p>
              <p className="text-[10px] uppercase tracking-wider text-neutral-500 font-medium">{role}</p>
            </div>
            <ThemeToggle />
            <a href="/switch-ui?to=new" className="px-4 py-2 text-sm font-medium rounded-lg bg-brand hover:bg-brand-dark text-brand-contrast transition-colors">
              Switch to new UI
            </a>
            {userTenants.length > 1 && (
              <TenantSwitcher tenants={userTenants} currentTenantId={tenant?.id} />
            )}
            <form action={logout}>
              <button className="px-4 py-2 text-sm font-medium bg-neutral-100 hover:bg-neutral-200 text-neutral-700 dark:bg-white/5 dark:hover:bg-white/10 dark:text-neutral-200 rounded-lg transition-colors">
                Logout
              </button>
            </form>
          </header>

          <main className="flex-grow w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-[max(1.5rem,env(safe-area-inset-bottom))] print:p-0 print:max-w-none">
            <PermissionsProvider permissions={permissions}>{children}</PermissionsProvider>
          </main>
        </div>
      </div>
    </ThemeProvider>
  )
}
