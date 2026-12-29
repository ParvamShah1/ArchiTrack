'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronRight, Phone } from 'lucide-react'
import { USAGE_STATUSES, agoLabel, statusInfo, telHref } from '@/lib/tenant-usage'
import { STATUS_STYLES } from './status-styles'

function StatusPill({ status }) {
  const s = statusInfo(status)
  return <span className={`inline-block whitespace-nowrap text-xs px-2.5 py-1 rounded-full font-medium ${STATUS_STYLES[status].pill}`}>{s.label}</span>
}

function CallLink({ tenant }) {
  const href = telHref(tenant.phone)
  if (!href) return null
  return (
    <a
      href={href}
      aria-label={`Call ${tenant.name}`}
      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/10 px-4 text-sm text-white hover:bg-white/5 transition-colors md:min-h-0 md:px-3 md:py-1.5"
    >
      <Phone size={14} />
      Call
    </a>
  )
}

export default function UsageList({ tenants, initialStatus }) {
  const [status, setStatus] = useState(statusInfo(initialStatus) ? initialStatus : null)
  const counts = Object.fromEntries(USAGE_STATUSES.map(s => [s.key, tenants.filter(t => t.status === s.key).length]))
  const shown = status ? tenants.filter(t => t.status === status) : tenants

  // Keep the filter in the address, so Back from a business returns to it.
  const choose = (key) => {
    const next = status === key ? null : key
    setStatus(next)
    window.history.replaceState(null, '', next ? `/admin/usage?status=${next}` : '/admin/usage')
  }

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {USAGE_STATUSES.map(s => (
          <button
            key={s.key}
            type="button"
            aria-pressed={status === s.key}
            onClick={() => choose(s.key)}
            className={`flex flex-col items-start justify-start rounded-2xl border p-4 text-left transition-colors ${
              status === s.key ? 'border-brand bg-white/[0.08]' : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
            }`}
          >
            <div className={`text-2xl font-bold ${STATUS_STYLES[s.key].number}`}>{counts[s.key]}</div>
            <div className="mt-1 text-sm font-medium text-white">{s.label}</div>
            <div className="mt-0.5 text-xs text-[#9A9A9A]">{s.hint}</div>
          </button>
        ))}
      </div>

      <div className="mb-3 flex min-h-[28px] items-center justify-between gap-3 text-sm text-[#C9C7C7]">
        <span>{shown.length} {shown.length === 1 ? 'tenant' : 'tenants'}</span>
        {status && (
          <button type="button" onClick={() => choose(status)} className="text-brand hover:underline">Show all</button>
        )}
      </div>

      {shown.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-12 text-center text-[#C9C7C7]">No tenants here.</div>
      ) : (
        <>
          {/* Phone */}
          <div className="space-y-3 md:hidden">
            {shown.map(t => (
              <div key={t.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <Link href={`/admin/usage/${t.id}`} className="block">
                  <div className="flex items-start justify-between gap-3">
                    <span className="min-w-0 break-words font-medium text-white">{t.name}</span>
                    <StatusPill status={t.status} />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    <div><dt className="text-xs text-[#9A9A9A]">Last entry</dt><dd className="text-white">{agoLabel(t.last_entry)}</dd></div>
                    <div><dt className="text-xs text-[#9A9A9A]">Last opened</dt><dd className="text-white">{agoLabel(t.last_open)}</dd></div>
                    <div><dt className="text-xs text-[#9A9A9A]">Days used (30)</dt><dd className="text-white">{t.days_30}</dd></div>
                    <div><dt className="text-xs text-[#9A9A9A]">Challans (30 days)</dt><dd className="text-white">{t.challans_30} <span className="text-[#9A9A9A]">was {t.challans_prev_30}</span></dd></div>
                  </dl>
                </Link>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <Link href={`/admin/usage/${t.id}`} className="inline-flex min-h-[44px] items-center gap-1 text-sm text-brand">
                    Details <ChevronRight size={14} />
                  </Link>
                  <CallLink tenant={t} />
                </div>
              </div>
            ))}
          </div>

          {/* Desktop */}
          <div className="hidden overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03] md:block">
            <table className="w-full">
              <thead className="bg-white/[0.02]">
                <tr className="text-left text-xs text-[#9A9A9A]">
                  <th className="px-5 py-3 font-semibold">Tenant</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 font-semibold">Last entry</th>
                  <th className="px-3 py-3 font-semibold">Last opened</th>
                  <th className="px-3 py-3 text-right font-semibold">Days used (30)</th>
                  <th className="px-3 py-3 text-right font-semibold">Challans (30 days)</th>
                  <th className="px-3 py-3 text-right font-semibold">30 days before</th>
                  <th className="px-5 py-3"><span className="sr-only">Call</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-sm">
                {shown.map(t => (
                  <tr key={t.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3 font-medium">
                      <Link href={`/admin/usage/${t.id}`} className="text-white hover:text-brand hover:underline">{t.name}</Link>
                    </td>
                    <td className="px-3 py-3"><StatusPill status={t.status} /></td>
                    <td className="whitespace-nowrap px-3 py-3 text-white">{agoLabel(t.last_entry)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-[#C9C7C7]">{agoLabel(t.last_open)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-white">{t.days_30}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-white">{t.challans_30}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-[#C9C7C7]">{t.challans_prev_30}</td>
                    <td className="px-5 py-3 text-right"><CallLink tenant={t} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <p className="mt-4 text-xs text-[#9A9A9A]">
        Last opened is approximate. It also counts when you sign in to a tenant&apos;s account yourself.
      </p>
    </>
  )
}
