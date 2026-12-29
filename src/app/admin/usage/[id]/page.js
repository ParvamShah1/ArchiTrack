import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, Phone } from 'lucide-react'
import { getTenantUsage } from '@/app/actions/admin-usage'
import { USAGE_FEATURES, agoLabel, last30Days, statusInfo, telHref, usageStatus } from '@/lib/tenant-usage'
import { formatDate, formatPhone } from '@/lib/utils'
import { STATUS_STYLES } from '../status-styles'

const card = 'rounded-2xl border border-white/10 bg-white/[0.03]'

export default async function AdminTenantUsagePage({ params }) {
  const [{ id }, result] = await Promise.all([params, getTenantUsage()])
  if (result.error) {
    return <div className="rounded-2xl border border-red-500/30 bg-red-500/[0.05] p-5 text-red-300">{result.error}</div>
  }
  const tenant = result.data.find(t => t.id === id)
  if (!tenant) notFound()

  const status = statusInfo(usageStatus(tenant))
  const days = last30Days(tenant.days)
  const busiest = Math.max(1, ...days.map(d => d.count))
  const tel = telHref(tenant.phone)

  const stats = [
    { label: 'Last entry', value: agoLabel(tenant.last_entry), sub: formatDate(tenant.last_entry) },
    { label: 'Last opened', value: agoLabel(tenant.last_open), sub: formatDate(tenant.last_open) },
    { label: 'Days used', value: `${tenant.days_30} of 30`, sub: `${tenant.days_7} of the last 7` },
    { label: 'Challans, last 30 days', value: tenant.challans_30, sub: `${tenant.challans_prev_30} in the 30 days before` },
  ]

  return (
    <div>
      <Link href="/admin/usage" className="mb-4 inline-flex items-center gap-2 text-sm text-[#C9C7C7] hover:text-white transition-colors">
        <ArrowLeft size={16} />
        Back to Usage
      </Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">{tenant.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-3 text-sm text-[#C9C7C7]">
            <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${STATUS_STYLES[status.key].pill}`}>{status.label}</span>
            Joined {formatDate(tenant.created_at)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {tel && (
            <a href={tel} className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-brand px-4 text-sm font-medium text-brand-contrast hover:bg-brand-dark transition-colors">
              <Phone size={16} />
              Call {formatPhone(tenant.phone)}
            </a>
          )}
          <Link href={`/admin/tenants/${tenant.id}`} className="inline-flex min-h-[44px] items-center rounded-full border border-white/10 px-4 text-sm text-white hover:bg-white/5 transition-colors">
            Manage tenant
          </Link>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(s => (
          <div key={s.label} className={`${card} p-4`}>
            <div className="text-xs text-[#9A9A9A]">{s.label}</div>
            <div className="mt-1 text-xl font-bold text-white">{s.value}</div>
            <div className="mt-0.5 text-xs text-[#C9C7C7]">{s.sub || '—'}</div>
          </div>
        ))}
      </div>

      <section className={`${card} mb-6 p-5`}>
        <h2 className="font-semibold text-white">Entries per day, last 30 days</h2>
        <p className="mt-1 text-xs text-[#9A9A9A]">
          {tenant.days_30 === 0 ? 'No entries in this period.' : `Busiest day: ${busiest} ${busiest === 1 ? 'entry' : 'entries'}`}
        </p>
        <ol className="mt-4 flex h-32 items-end gap-[3px] border-b border-white/15">
          {days.map(d => {
            const text = `${formatDate(d.day)}: ${d.count} ${d.count === 1 ? 'entry' : 'entries'}`
            return (
              <li key={d.day} title={text} className="flex h-full flex-1 items-end">
                <span className="sr-only">{text}</span>
                {d.count > 0 && (
                  <span aria-hidden="true" className="block w-full rounded-t-[3px] bg-brand" style={{ height: `${Math.max(4, (d.count / busiest) * 100)}%` }} />
                )}
              </li>
            )
          })}
        </ol>
        <div className="mt-2 flex justify-between text-xs text-[#9A9A9A]">
          <span>{formatDate(days[0].day)}</span>
          <span>Today</span>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={`${card} overflow-hidden`}>
          <h2 className="border-b border-white/10 px-5 py-4 font-semibold text-white">What they use</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-[#9A9A9A]">
                <th className="px-5 py-2 font-semibold">Feature</th>
                <th className="px-3 py-2 text-right font-semibold">Last 30 days</th>
                <th className="px-5 py-2 text-right font-semibold">Last used</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {USAGE_FEATURES.map(f => {
                const used = tenant.features[f.key]
                return (
                  <tr key={f.key}>
                    <td className="px-5 py-2.5 text-white">{f.label}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-white">{used?.count_30 || 0}</td>
                    <td className="whitespace-nowrap px-5 py-2.5 text-right text-[#C9C7C7]">{agoLabel(used?.last)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>

        <section className={`${card} overflow-hidden`}>
          <h2 className="border-b border-white/10 px-5 py-4 font-semibold text-white">Logins</h2>
          {tenant.members.length === 0 ? (
            <p className="p-5 text-sm text-[#C9C7C7]">No one can sign in to this tenant yet.</p>
          ) : (
            <ul className="divide-y divide-white/10 text-sm">
              {tenant.members.map(m => (
                <li key={m.email} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <div className="truncate text-white">{m.email}</div>
                    <div className="text-xs capitalize text-[#9A9A9A]">{m.role}</div>
                  </div>
                  <div className="shrink-0 text-[#C9C7C7]">{agoLabel(m.last_open)}</div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
