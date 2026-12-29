import { getTenantUsage } from '@/app/actions/admin-usage'
import { withStatus } from '@/lib/tenant-usage'
import UsageList from './usage-list'

export default async function AdminUsagePage({ searchParams }) {
  const [result, params] = await Promise.all([getTenantUsage(), searchParams])

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-white">Usage</h1>
        <p className="text-[#C9C7C7] mt-1 max-w-2xl">
          Status depends on entries: challans, quotations, payments, customers, sites, stock and purchases.
        </p>
      </div>
      {result.error ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/[0.05] p-5 text-red-300">{result.error}</div>
      ) : (
        <UsageList tenants={withStatus(result.data)} initialStatus={params?.status || null} />
      )}
    </div>
  )
}
