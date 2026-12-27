import { getDashboardContext } from '@/app/actions/auth'
import { resolvePermissions } from '@/lib/permissions'
import { PermissionsProvider } from '@/components/permissions-context'
import { redirect } from 'next/navigation'
import AppNav from './app-nav'
import NoWheelNumberInputs from '@/components/no-wheel-number-inputs'
import FieldErrors from '@/components/field-errors'
import { ThemeProvider } from '@/components/theme-provider'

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
      <div className="min-h-screen bg-neutral-50 dark:bg-[#131315] text-neutral-900 dark:text-neutral-50 flex flex-col transition-colors">
        <NoWheelNumberInputs />
        <FieldErrors />
        <AppNav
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

        {/* Phone: room for the bottom tab bar. Desktop: the top bar is sticky. */}
        <main className="flex-grow w-full min-w-0 max-md:max-w-[560px] max-md:mx-auto px-5 max-md:px-4 max-md:text-[14px] max-md:leading-[1.35] md:px-6 lg:px-[34px] pt-[max(1.5rem,env(safe-area-inset-top))] max-md:pt-[calc(8px+env(safe-area-inset-top))] md:pt-6 pb-[calc(9rem+env(safe-area-inset-bottom))] max-md:[&:not(:has(.action-bar))]:pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-8 print:!p-0 print:max-w-none">
          <PermissionsProvider permissions={permissions}>{children}</PermissionsProvider>
        </main>
      </div>
    </ThemeProvider>
  )
}
