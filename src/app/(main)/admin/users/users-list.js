'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Trash2, KeyRound, Send } from 'lucide-react'
import { deleteAuthUser, resetMemberPassword, resendInvite } from '@/app/actions/admin'

export default function UsersList({ users }) {
  const router = useRouter()

  async function handleDelete(userId, email, memberships) {
    if (memberships.length > 0) {
      alert('Remove the user from all tenants before deleting their auth account.')
      return
    }
    if (!confirm(`Delete auth user ${email}? They will no longer be able to log in.`)) return
    const result = await deleteAuthUser(userId)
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

  async function handleResendInvite(email) {
    if (!confirm(`Send a fresh invite email to ${email}?`)) return
    const result = await resendInvite(email)
    if (result.error) alert('Error: ' + result.error)
    else alert(`Invite re-sent to ${email}.`)
  }

  if (users.length === 0) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-12 text-center text-[#C9C7C7]">
        No users yet.
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden">
      <table className="w-full">
        <thead className="bg-white/[0.02]">
          <tr className="text-left text-xs text-[#6B6B6B] uppercase">
            <th className="px-6 py-3 font-semibold">Email</th>
            <th className="px-6 py-3 font-semibold">Status</th>
            <th className="px-6 py-3 font-semibold text-right">Last login</th>
            <th className="px-6 py-3 font-semibold text-right">Created</th>
            <th className="px-6 py-3"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/10">
          {users.map(u => (
            <tr key={u.id} className="hover:bg-white/[0.02]">
              <td className="px-6 py-3 font-medium text-white">{u.email}</td>
              <td className="px-6 py-3">
                {u.invite_pending && u.memberships.length === 0 ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300">
                    Invite pending
                  </span>
                ) : u.memberships.length === 0 ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-500/15 text-amber-300">
                    Not onboarded
                  </span>
                ) : u.memberships.length === 1 ? (
                  <span className="inline-flex items-center gap-2">
                    <Link
                      href={`/admin/tenants/${u.memberships[0].tenant_id}`}
                      className="text-sm text-white hover:text-brand transition-colors"
                    >
                      {u.memberships[0].tenant_name}
                    </Link>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono bg-white/5 text-[#C9C7C7]">
                      {u.memberships[0].role}
                    </span>
                  </span>
                ) : (
                  <span className="text-sm text-[#C9C7C7]">{u.memberships.length} tenants</span>
                )}
              </td>
              <td className="px-6 py-3 text-right text-sm text-[#C9C7C7]">
                {u.last_sign_in_at
                  ? new Date(u.last_sign_in_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                  : <span className="text-[#6B6B6B]">—</span>}
              </td>
              <td className="px-6 py-3 text-right text-sm text-[#C9C7C7]">
                {new Date(u.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
              </td>
              <td className="px-6 py-3 text-right">
                <div className="inline-flex items-center gap-1">
                  {u.invite_pending && (
                    <button
                      onClick={() => handleResendInvite(u.email)}
                      title="Resend invite email"
                      className="p-2 rounded-lg text-blue-300 hover:bg-white/10 hover:text-white transition-colors"
                    >
                      <Send size={14} />
                    </button>
                  )}
                  <button
                    onClick={() => handleResetPassword(u.email)}
                    title="Reset password"
                    className="p-2 rounded-lg text-[#C9C7C7] hover:bg-white/10 hover:text-white transition-colors"
                  >
                    <KeyRound size={14} />
                  </button>
                  <button
                    onClick={() => handleDelete(u.id, u.email, u.memberships)}
                    title={u.memberships.length > 0 ? 'Remove from all tenants first' : 'Delete auth user'}
                    disabled={u.memberships.length > 0}
                    className="p-2 rounded-lg text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
