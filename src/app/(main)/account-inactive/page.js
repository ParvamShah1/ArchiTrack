import { createClient } from '@/lib/supabase/server'
import { logout } from '@/app/actions/auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import AuthShell, { authButton } from '@/app/(main)/login/auth-shell'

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
    <AuthShell title="Your account is inactive">
      <p className="muted">
        This business account has been deactivated, so it can&apos;t be used right now.
        Your data is safe and nothing has been deleted. Access is restored as soon as
        the account is reactivated.
      </p>

      <p className="muted">
        Please contact support for further steps.
      </p>

      <p className="text-[15px] muted break-all">
        Signed in as {user.email}
      </p>

      {activeOthers.length > 0 && (
        <Link href="/select-tenant" className={`${authButton} mt-2`}>
          Switch to another business
        </Link>
      )}

      <form action={logout}>
        <button type="submit" className="btn btn-secondary w-full">
          Sign out
        </button>
      </form>
    </AuthShell>
  )
}
