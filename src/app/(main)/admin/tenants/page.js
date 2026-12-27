import Link from 'next/link'
import { listTenantsAdmin } from '@/app/actions/admin'

export default async function AdminTenantsPage() {
  const result = await listTenantsAdmin()
  const tenants = result.data || []

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-white">Tenants</h1>
        <p className="text-[#C9C7C7] mt-1 max-w-2xl">
          Businesses that have completed onboarding. Tenants appear here once their owner finishes setup at <span className="font-mono text-brand">/onboard</span>.
        </p>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden">
        {tenants.length === 0 ? (
          <div className="p-12 text-center text-[#C9C7C7]">No tenants yet.</div>
        ) : (
          <table className="w-full">
            <thead className="bg-white/[0.02]">
              <tr className="text-left text-xs text-[#6B6B6B] uppercase">
                <th className="px-6 py-3 font-semibold">Name</th>
                <th className="px-6 py-3 font-semibold">Status</th>
                <th className="px-6 py-3 font-semibold">Phone</th>
                <th className="px-6 py-3 font-semibold">GSTIN</th>
                <th className="px-6 py-3 font-semibold text-right">Members</th>
                <th className="px-6 py-3 font-semibold text-right">Created</th>
                <th className="px-6 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {tenants.map(t => (
                <tr key={t.id} className="hover:bg-white/[0.02]">
                  <td className="px-6 py-3 font-medium text-white">{t.name}</td>
                  <td className="px-6 py-3">
                    <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                      t.is_active === false ? 'bg-red-500/15 text-red-400' : 'bg-emerald-500/15 text-emerald-400'
                    }`}>
                      {t.is_active === false ? 'Inactive' : 'Active'}
                    </span>
                  </td>
                  <td className="px-6 py-3 text-[#C9C7C7]">{t.phone || '—'}</td>
                  <td className="px-6 py-3 font-mono text-xs text-[#C9C7C7]">{t.gstin || '—'}</td>
                  <td className="px-6 py-3 text-right text-white">{t.member_count}</td>
                  <td className="px-6 py-3 text-right text-sm text-[#C9C7C7]">
                    {new Date(t.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </td>
                  <td className="px-6 py-3 text-right">
                    <Link href={`/admin/tenants/${t.id}`} className="text-sm text-brand hover:underline">Manage</Link>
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
