'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { inviteTeamMember, updateTeamMemberRole, removeTeamMember, resendTeamInvite } from '@/app/actions/team'
import { UserPlus, Trash2, Send, X, User, ShieldCheck } from 'lucide-react'
import SettingsRow from './settings-row'
import AccessEditor from './access-editor'
import { hasCustomAccess } from '@/lib/permissions'

const ROLE_OPTIONS = [
  { value: 'staff', label: 'Staff', desc: 'Day-to-day work. No money pages, no deleting.' },
  { value: 'viewer', label: 'Viewer', desc: 'Can create new records but not edit or delete. No money pages; inventory is read-only.' },
]
// Managers are set by ArchiTrack support; shown so their row reads correctly
const MANAGER_OPTION = { value: 'manager', label: 'Manager' }

export default function TeamEditor({ members = [], loadError = null, tenant = null }) {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [notice, setNotice] = useState('')
  const [role, setRole] = useState('staff')
  const [accessFor, setAccessFor] = useState(null)

  async function handleInvite(e) {
    e.preventDefault()
    setSaving(true)
    setNotice('')
    const fd = new FormData(e.target)
    const email = fd.get('email')
    const result = await inviteTeamMember(fd)
    setSaving(false)
    if (result?.error) {
      alert('Error: ' + result.error)
      return
    }
    setNotice(result.invited
      ? `Invite sent to ${email}. They'll get an email to set their own password, then they can log in.`
      : `${email} already had an ArchiTrack login, so they've been added straight away. They can log in now.`)
    e.target.reset()
    setRole('staff')
    setIsOpen(false)
    router.refresh()
  }

  async function handleRoleChange(m, newRole) {
    if (newRole === m.role) return
    if (hasCustomAccess(m.role, m.permissions)
      && !confirm(`${m.email} has custom access. Changing the role starts their access again from the new role's defaults. Continue?`)) return
    setBusyId(m.id)
    setNotice('')
    const result = await updateTeamMemberRole(m.id, newRole)
    setBusyId(null)
    if (result?.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  async function handleRemove(m) {
    if (!confirm(`Remove ${m.email} from your team? They will no longer be able to open this business.`)) return
    setBusyId(m.id)
    setNotice('')
    const result = await removeTeamMember(m.id)
    setBusyId(null)
    if (result?.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  async function handleResend(m) {
    setBusyId(m.id)
    setNotice('')
    const result = await resendTeamInvite(m.id)
    setBusyId(null)
    if (result?.error) alert('Error: ' + result.error)
    else setNotice(`Invite re-sent to ${m.email}.`)
  }

  const inputClass = 'w-full px-4 py-3 text-base sm:text-sm bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand'

  return (
    <SettingsRow
      title="Team"
      hint="People who can log in to this business. Invite staff by email — they set their own password from their own phone. Use Access to choose exactly what each person can see and do."
      action={!isOpen && (
        <button
          onClick={() => { setIsOpen(true); setNotice('') }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium text-sm transition-colors"
        >
          <UserPlus size={16} /> Invite Member
        </button>
      )}
    >
      {loadError && (
        <p className="text-sm text-red-600 dark:text-red-400 mb-2">Couldn&apos;t load your team: {loadError}</p>
      )}

      {members.map(m => {
        const isOwner = m.role === 'owner'
        return (
          <div key={m.id} className="border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 mb-2 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-neutral-100 dark:bg-white/5 hidden sm:flex items-center justify-center text-neutral-600 dark:text-neutral-300">
                <User size={18} />
              </div>
              <div className="min-w-0">
                <div className="font-medium text-neutral-900 dark:text-neutral-100 truncate">{m.email}</div>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  {isOwner && (
                    <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-brand/10 text-brand border border-brand/20">Owner</span>
                  )}
                  {m.is_you && (
                    <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-white/5 text-neutral-600 dark:text-neutral-300">You</span>
                  )}
                  {m.invite_pending && (
                    <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">Invite pending</span>
                  )}
                  {!isOwner && hasCustomAccess(m.role, m.permissions) && (
                    <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-brand/10 text-brand border border-brand/20">Custom access</span>
                  )}
                </div>
              </div>
            </div>

            {!isOwner && (
              <div className="flex items-center gap-1 flex-shrink-0">
                <select
                  value={m.role}
                  onChange={(e) => handleRoleChange(m, e.target.value)}
                  disabled={busyId === m.id}
                  aria-label={`Role for ${m.email}`}
                  className="flex-1 sm:flex-none min-h-[44px] px-3 text-base sm:text-sm bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand disabled:opacity-50"
                >
                  {(m.role === 'manager' ? [MANAGER_OPTION, ...ROLE_OPTIONS] : ROLE_OPTIONS).map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
                <button onClick={() => setAccessFor(m)} disabled={busyId === m.id}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 text-sm font-medium border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors disabled:opacity-50">
                  <ShieldCheck size={16} /> Access
                </button>
                {m.invite_pending && (
                  <button onClick={() => handleResend(m)} disabled={busyId === m.id} title="Resend invite email"
                    className="inline-flex items-center justify-center w-11 h-11 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors disabled:opacity-50">
                    <Send size={17} />
                  </button>
                )}
                <button onClick={() => handleRemove(m)} disabled={busyId === m.id} title="Remove from team"
                  className="inline-flex items-center justify-center w-11 h-11 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors disabled:opacity-50">
                  <Trash2 size={17} />
                </button>
              </div>
            )}
          </div>
        )
      })}

      {notice && (
        <p className="text-emerald-700 dark:text-emerald-400 text-sm mt-2">{notice}</p>
      )}

      {accessFor && (
        <AccessEditor
          key={accessFor.id}
          member={accessFor}
          tenant={tenant}
          onClose={() => setAccessFor(null)}
          onSaved={() => {
            setNotice(`Access saved for ${accessFor.email}. It applies the next time they open a page.`)
            setAccessFor(null)
            router.refresh()
          }}
        />
      )}

      {isOpen && (
        <form onSubmit={handleInvite}
          className="mt-4 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 sm:p-5 bg-neutral-50 dark:bg-neutral-900 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Invite Member</h3>
            <button type="button" onClick={() => setIsOpen(false)} aria-label="Cancel"
              className="inline-flex items-center justify-center w-11 h-11 -m-2 text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 rounded-lg">
              <X size={18} />
            </button>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Email</label>
            <input name="email" type="email" required autoComplete="off" placeholder="staff@example.com" className={inputClass} />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Role</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ROLE_OPTIONS.map(r => (
                <label key={r.value}
                  className={`flex gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    role === r.value
                      ? 'border-brand bg-brand/5'
                      : 'border-neutral-200 dark:border-neutral-800 hover:bg-white dark:hover:bg-white/5'
                  }`}>
                  <input type="radio" name="role" value={r.value} checked={role === r.value}
                    onChange={() => setRole(r.value)} className="mt-1 accent-[var(--color-brand)]" />
                  <span>
                    <span className="block text-sm font-semibold">{r.label}</span>
                    <span className="block text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">{r.desc}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex flex-col-reverse sm:flex-row gap-3">
            <button type="button" onClick={() => setIsOpen(false)} disabled={saving}
              className="flex-1 px-4 py-2.5 bg-neutral-200 dark:bg-neutral-700 hover:bg-neutral-300 dark:hover:bg-neutral-600 rounded-xl font-medium transition-colors disabled:opacity-50">
              Cancel
            </button>
            <button type="submit" disabled={saving}
              className="flex-1 px-4 py-2.5 bg-brand text-brand-contrast hover:bg-brand-dark rounded-xl font-medium transition-colors disabled:opacity-50">
              {saving ? 'Sending...' : 'Send Invite'}
            </button>
          </div>
        </form>
      )}
    </SettingsRow>
  )
}
