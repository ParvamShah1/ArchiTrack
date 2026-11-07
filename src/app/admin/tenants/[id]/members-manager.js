'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { addTenantMember, removeTenantMember, resetMemberPassword } from '@/app/actions/admin'
import { Plus, Trash2, KeyRound } from 'lucide-react'

const ROLES = ['owner', 'staff', 'viewer']
const ROLE_DESC = {
  owner: 'Full access — payments, settings, deletions, everything',
  staff: 'Day-to-day operations; no money pages, no deletions',
  viewer: 'Can create new records (except inventory). Cannot edit, delete, or open money pages. Inventory is read-only.',
}

export default function MembersManager({ tenantId, initialMembers }) {
  const router = useRouter()
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)

  async function handleAdd(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setNotice(null)

    const formData = new FormData(e.target)
    formData.set('tenant_id', tenantId)
    const result = await addTenantMember(formData)

    if (result.error) {
      setError(result.error)
      setBusy(false)
    } else {
      if (result.invited) setNotice(`Invite sent to ${formData.get('email')}. They'll set their own password from the email link.`)
      e.target.reset()
      setBusy(false)
      router.refresh()
    }
  }

  async function handleRemove(memberId, email) {
    if (!confirm(`Remove ${email} from this tenant?`)) return
    const result = await removeTenantMember(memberId, tenantId)
    if (result.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  async function handleResetPassword(email) {
    const pwd = prompt(`Reset password for ${email}. Enter the new password:`)
    if (!pwd) return
    if (pwd.length < 6) {
      alert('Password must be at least 6 characters')
      return
    }
    const result = await resetMemberPassword(email, pwd)
    if (result.error) alert('Error: ' + result.error)
    else alert('Password updated.')
  }

  const inputClass = "px-3 py-2 bg-[#131315] border border-white/10 text-[#FAFAFA] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent placeholder-[#6B6B6B]"

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
        <h2 className="text-lg font-semibold text-white mb-4">Add member</h2>
        <p className="text-xs text-[#C9C7C7] mb-4">
          If the email already has an auth account, it&apos;s reused (password ignored). For a new email, leave the password blank to send them an invite email so they set their own password &mdash; or type one to create the account directly.
        </p>

        <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            type="email"
            name="email"
            placeholder="user@example.com"
            required
            className={inputClass + ' md:col-span-1'}
          />
          <input
            type="password"
            name="password"
            placeholder="Password (blank = email invite)"
            className={inputClass + ' md:col-span-1'}
          />
          <select
            name="role"
            defaultValue="staff"
            className={inputClass + ' md:col-span-1'}
          >
            {ROLES.map(r => <option key={r} value={r} className="bg-[#131315] text-white">{r}</option>)}
          </select>
          <button
            type="submit"
            disabled={busy}
            className="md:col-span-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-brand hover:bg-brand-dark text-brand-contrast text-sm font-semibold transition-colors disabled:opacity-50"
          >
            <Plus size={16} />
            {busy ? 'Adding...' : 'Add member'}
          </button>
        </form>

        {notice && (
          <div className="mt-3 px-3 py-2 bg-brand/10 border border-brand/30 rounded-lg text-xs text-brand">
            {notice}
          </div>
        )}

        {error && (
          <div className="mt-3 px-3 py-2 bg-red-500/10 border border-red-500/30 rounded-lg text-xs text-red-300">
            {error}
          </div>
        )}

        <div className="mt-4 text-[11px] text-[#C9C7C7] space-y-0.5">
          {ROLES.map(r => (
            <div key={r}><span className="font-mono text-brand">{r}</span> — {ROLE_DESC[r]}</div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10">
          <h2 className="font-semibold text-white">Members ({initialMembers.length})</h2>
        </div>
        {initialMembers.length === 0 ? (
          <div className="p-8 text-center text-[#C9C7C7] text-sm">No members yet.</div>
        ) : (
          <table className="w-full">
            <thead className="bg-white/[0.02]">
              <tr className="text-left text-xs text-[#6B6B6B] uppercase">
                <th className="px-6 py-3 font-semibold">Email</th>
                <th className="px-6 py-3 font-semibold">Role</th>
                <th className="px-6 py-3 font-semibold text-right">Added</th>
                <th className="px-6 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {initialMembers.map(m => (
                <tr key={m.id} className="hover:bg-white/[0.02]">
                  <td className="px-6 py-3 font-medium text-white">{m.email}</td>
                  <td className="px-6 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                      m.role === 'owner' ? 'bg-brand/15 text-brand'
                      : m.role === 'staff' ? 'bg-blue-500/15 text-blue-300'
                      : 'bg-white/5 text-[#C9C7C7]'
                    }`}>
                      {m.role}
                    </span>
                  </td>
                  <td className="px-6 py-3 text-right text-sm text-[#C9C7C7]">
                    {new Date(m.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </td>
                  <td className="px-6 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => handleResetPassword(m.email)}
                        title="Reset password"
                        className="p-2 rounded-lg text-[#C9C7C7] hover:bg-white/10 hover:text-white transition-colors"
                      >
                        <KeyRound size={14} />
                      </button>
                      <button
                        onClick={() => handleRemove(m.id, m.email)}
                        title="Remove from tenant"
                        className="p-2 rounded-lg text-red-400 hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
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
