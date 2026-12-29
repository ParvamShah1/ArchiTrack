import { createClient } from '@/lib/supabase/server'
import { logout } from '@/app/actions/auth'
import { redirect } from 'next/navigation'
import { AlertCircle } from 'lucide-react'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

// Shown when a tenant has been deactivated from the admin panel. Deliberately
// self-contained: it does not use the dashboard layout (which would redirect
// straight back here) and reads nothing from the tenant's business data.
export default async function AccountInactivePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // If every tenant this user belongs to is active, they don't belong here.
  // Send them back rather than stranding them on a dead-end screen.
  const { data: memberships } = await supabase
    .from('tenant_members')
    .select('tenant_id, tenants(id, name, is_active)')
    .eq('user_id', user.id)

  const rows = memberships || []
  const activeOthers = rows.filter(m => m.tenants?.is_active)

  if (rows.length > 0 && activeOthers.length === rows.length) {
    redirect('/dashboard')
  }

  return (
    <div className="min-h-dvh flex items-center justify-center bg-neutral-50 dark:bg-[#131315] px-4 py-10">
      <div className="w-full max-w-md text-center">
        <div className="mx-auto mb-6 w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-500/15 flex items-center justify-center text-amber-600 dark:text-amber-400">
          <AlertCircle size={28} />
        </div>

        <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-100">
          Your account is inactive
        </h1>

        <p className="mt-3 text-neutral-600 dark:text-neutral-400 leading-relaxed">
          This business account has been deactivated, so it can&apos;t be used right now.
          Your data is safe and nothing has been deleted — access is restored as soon as
          the account is reactivated.
        </p>

        <p className="mt-4 text-neutral-600 dark:text-neutral-400">
          Please contact support for further steps.
        </p>

        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-500">
          Signed in as {user.email}
        </p>

        {activeOthers.length > 0 && (
          <Link
            href="/select-tenant"
            className="mt-8 inline-block w-full bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors"
          >
            Switch to another business
          </Link>
        )}

        <form action={logout} className="mt-3">
          <button
            type="submit"
            className="w-full px-6 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors"
          >
            Sign out
          </button>
        </form>
      </div>
    </div>
  )
}
