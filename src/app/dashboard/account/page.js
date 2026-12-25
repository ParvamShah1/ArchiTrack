import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ChevronRight, LogOut } from 'lucide-react'
import { getDashboardContext, logout } from '@/app/actions/auth'
import ThemeToggle from '@/components/theme-toggle'
import TenantSwitcher from '../tenant-switcher'
import { PageTitle } from '@/components/ui/hub'

// Account: dark mode, switch shop, log out. Reached from Home on a phone
// (on a computer these sit in the top bar).
export default async function AccountPage() {
  const ctx = await getDashboardContext()
  if (!ctx?.user) redirect('/login')
  const { user, role, tenant, userTenants } = ctx
  const row = 'flex items-center justify-between gap-3 min-h-[64px] py-2.5'

  return (
    <div className="max-w-xl">
      <PageTitle title="Account" sub={user.email} />
      <div className="flex flex-col rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 px-4 divide-y divide-neutral-100 dark:divide-neutral-800">
        <div className={row}>
          <span className="flex flex-col">
            <span className="text-[17px] font-semibold">Dark mode</span>
            <span className="text-[15px] text-neutral-600 dark:text-neutral-400">Tap to switch light and dark</span>
          </span>
          <ThemeToggle className="!w-11 !h-11" />
        </div>
        <div className={row}>
          <span className="flex flex-col min-w-0">
            <span className="text-[17px] font-semibold">Shop</span>
            <span className="text-[15px] text-neutral-600 dark:text-neutral-400 truncate">{tenant?.name} · {role}</span>
          </span>
          {userTenants.length > 1 && <TenantSwitcher tenants={userTenants} currentTenantId={tenant?.id} />}
        </div>
        {role === 'owner' && (
          <Link href="/dashboard/settings" className={row}>
            <span className="flex flex-col">
              <span className="text-[17px] font-semibold">Settings</span>
              <span className="text-[15px] text-neutral-600 dark:text-neutral-400">Business, team, bill printing, sizes</span>
            </span>
            <ChevronRight size={20} className="text-neutral-600 dark:text-neutral-400" />
          </Link>
        )}
        <form action={logout}>
          <button className={`${row} w-full text-left text-[17px] font-semibold text-red-700 dark:text-red-400`}>
            Log out <LogOut size={20} />
          </button>
        </form>
      </div>
    </div>
  )
}
