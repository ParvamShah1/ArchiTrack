import { redirect } from 'next/navigation'
import { getDashboardContext, logout } from '@/app/actions/auth'
import { getNav } from '@/lib/nav-server'
import { isFeatureEnabled } from '@/lib/features'
import { DarkModeSwitch } from '@/components/theme-toggle'
import ScreenHeader from '@/components/ui/screen-header'
import OldUiLink from '@/components/ui/old-ui-link'
import { RowLink, SearchButton, canSearchShop } from '@/components/ui/hub'

// Account: dark mode, switch shop, password, log out. Reached from Home on a
// phone (on a computer most of these sit in the top bar).
export default async function AccountPage() {
  const ctx = await getDashboardContext()
  if (!ctx?.user) redirect('/login')
  const { user, role, tenant, userTenants } = ctx
  const { tabs } = await getNav()

  return (
    <div className="max-w-xl">
      <ScreenHeader back="/dashboard" title="Account">{canSearchShop(tabs) && <SearchButton />}</ScreenHeader>
      <div className="flex flex-col gap-4">
        <DarkModeSwitch />
        <div className="list-card">
          {role === 'owner' && <RowLink href="/dashboard/settings" title="Settings" hint="Business, team, bill printing, sizes" />}
          {role === 'owner' && isFeatureEnabled(tenant, 'code_to_code') && (
            <RowLink href="/dashboard/settings?tab=code" title="Panel categories" hint="For Code to Code" />
          )}
          {userTenants.length > 1 ? (
            <RowLink href={`/select-tenant?here=${tenant?.id || ''}`} title="Switch shop" hint={<>{tenant?.name}, <span className="capitalize">{role}</span></>} />
          ) : (
            <div className="row">
              <span className="flex flex-col gap-px min-w-0 leading-[1.35]">
                <span className="row-title">Shop</span>
                <span className="row-sub">{tenant?.name}, <span className="capitalize">{role}</span></span>
              </span>
            </div>
          )}
          <RowLink href="/auth/reset-password" title="Change password" />
          <form action={logout}>
            <button className="row w-full text-left hover:opacity-80 transition-opacity">
              <span className="flex flex-col gap-px min-w-0 leading-[1.35]">
                <span className="row-title">Log out</span>
                <span className="row-sub break-all">{user.email}</span>
              </span>
            </button>
          </form>
        </div>
        <OldUiLink className="link self-start" />
      </div>
    </div>
  )
}
