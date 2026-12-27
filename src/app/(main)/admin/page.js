import Link from 'next/link'
import { Building2, UserPlus, Users } from 'lucide-react'
import { listTenantsAdmin, listAuthUsers } from '@/app/actions/admin'

export default async function AdminHomePage() {
  const [tenantsResult, usersResult] = await Promise.all([listTenantsAdmin(), listAuthUsers()])
  const tenants = tenantsResult.data || []
  const users = usersResult.data || []
  const pendingUsers = users.filter(u => u.memberships.length === 0)

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Super Admin</h1>
          <p className="text-[#C9C7C7] mt-1 max-w-2xl">
            Provision auth users so they can sign in and onboard their own business. Once a user finishes onboarding, their tenant appears below and you can attach additional staff.
          </p>
        </div>
        <Link
          href="/admin/users/new"
          className="inline-flex items-center gap-2 bg-brand hover:bg-brand-dark text-brand-contrast px-4 py-2 rounded-full font-medium transition-colors"
        >
          <UserPlus size={18} />
          Create User
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="text-sm text-[#C9C7C7] mb-1">Total users</div>
          <div className="text-3xl font-bold text-white">{users.length}</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="text-sm text-[#C9C7C7] mb-1">Not onboarded yet</div>
          <div className="text-3xl font-bold text-amber-300">{pendingUsers.length}</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="text-sm text-[#C9C7C7] mb-1">Active tenants</div>
          <div className="text-3xl font-bold text-white">{tenants.length}</div>
        </div>
      </div>

      {pendingUsers.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.05] p-5 mb-6">
          <div className="flex items-start gap-3">
            <Users size={18} className="text-amber-300 mt-0.5 shrink-0" />
            <div className="text-sm text-amber-100">
              <div className="font-medium">{pendingUsers.length} user{pendingUsers.length === 1 ? '' : 's'} hasn&apos;t finished onboarding yet.</div>
              <div className="text-amber-200/80 mt-1">
                When they sign in, they&apos;ll be routed to <span className="font-mono">/onboard</span> to set up their business. You can&apos;t add tenant members until their tenant exists. <Link href="/admin/users" className="underline">See all users →</Link>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <h2 className="font-semibold text-white inline-flex items-center gap-2">
            <Building2 size={16} className="text-brand" />
            Onboarded tenants
          </h2>
          <Link href="/admin/tenants" className="text-sm text-brand hover:underline">View all →</Link>
        </div>
        {tenants.length === 0 ? (
          <div className="p-8 text-center text-[#C9C7C7] text-sm">
            No tenants yet. Once a user completes onboarding, their tenant will appear here.
          </div>
        ) : (
          <table className="w-full">
            <thead className="bg-white/[0.02]">
              <tr className="text-left text-xs text-[#6B6B6B] uppercase">
                <th className="px-6 py-3 font-semibold">Name</th>
                <th className="px-6 py-3 font-semibold">GSTIN</th>
                <th className="px-6 py-3 font-semibold text-right">Members</th>
                <th className="px-6 py-3 font-semibold text-right">Created</th>
                <th className="px-6 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {tenants.slice(0, 8).map(t => (
                <tr key={t.id} className="hover:bg-white/[0.02]">
                  <td className="px-6 py-3 font-medium text-white">{t.name}</td>
                  <td className="px-6 py-3 font-mono text-xs text-[#C9C7C7]">{t.gstin || '—'}</td>
                  <td className="px-6 py-3 text-right text-white">{t.member_count}</td>
                  <td className="px-6 py-3 text-right text-sm text-[#C9C7C7]">
                    {new Date(t.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </td>
                  <td className="px-6 py-3 text-right">
                    <Link href={`/admin/tenants/${t.id}`} className="text-sm text-brand hover:underline">
                      Manage
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
