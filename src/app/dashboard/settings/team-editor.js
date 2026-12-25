'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { inviteTeamMember, updateTeamMemberRole, removeTeamMember, resendTeamInvite } from '@/app/actions/team'
import { Plus, Trash2, Send, X } from 'lucide-react'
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

  const roleWord = (r) => (r === 'owner' ? 'Owner' : r === 'manager' ? 'Manager' : ROLE_OPTIONS.find(o => o.value === r)?.label || r)

  return (
    <SettingsRow
      title="Team"
      hint="People who can log in to this business. Invite staff by email; they set their own password from their own phone. Use Access to choose exactly what each person can see and do."
      action={!isOpen && (
        <button onClick={() => { setIsOpen(true); setNotice('') }} className="btn btn-primary">
          <Plus size={20} /> Invite
        </button>
      )}
    >
      {loadError && (
        <p role="alert" className="status-bad mb-2">Couldn&apos;t load your team: {loadError}</p>
      )}

      {members.length > 0 && (
        <div className="list-card">
          {members.map(m => {
            const isOwner = m.role === 'owner'
            return (
              <div key={m.id} className="py-3 flex flex-col md:flex-row md:items-center gap-x-4 gap-y-2.5">
                <div className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="row-title break-all">{m.email}</span>
                  <span className="row-sub">
                    {roleWord(m.role)}
                    {m.is_you && ' · You'}
                    {m.invite_pending && <> · <span className="status-warn">Invite pending</span></>}
                    {!isOwner && hasCustomAccess(m.role, m.permissions) && ' · Custom access'}
                  </span>
                </div>

                {!isOwner && (
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={m.role}
                      onChange={(e) => handleRoleChange(m, e.target.value)}
                      disabled={busyId === m.id}
                      aria-label={`Role for ${m.email}`}
                      className="field field-sm flex-1 md:flex-none md:w-32"
                    >
                      {(m.role === 'manager' ? [MANAGER_OPTION, ...ROLE_OPTIONS] : ROLE_OPTIONS).map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                    <button onClick={() => setAccessFor(m)} disabled={busyId === m.id} className="btn btn-secondary btn-sm h-11">
                      Access
                    </button>
                    {m.invite_pending && (
                      <button onClick={() => handleResend(m)} disabled={busyId === m.id} title="Resend invite email" aria-label={`Resend invite email to ${m.email}`}
                        className="btn-icon-plain">
                        <Send size={20} />
                      </button>
                    )}
                    <button onClick={() => handleRemove(m)} disabled={busyId === m.id} title="Remove from team" aria-label={`Remove ${m.email} from team`}
                      className="btn-icon-plain -mr-2 text-red-700 dark:text-red-400">
                      <Trash2 size={20} />
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {notice && (
        <p role="status" className="status-ok mt-3">{notice}</p>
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
        <form onSubmit={handleInvite} className="card mt-3 p-4 md:p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[19px] font-semibold">Invite member</h3>
            <button type="button" onClick={() => setIsOpen(false)} aria-label="Cancel" className="btn-icon-plain -mr-2">
              <X size={22} />
            </button>
          </div>
          <div>
            <label htmlFor="invite_email" className="field-label">Email</label>
            <input id="invite_email" name="email" type="email" required autoComplete="off" placeholder="staff@example.com" className="field" />
          </div>
          <div>
            <span id="invite_role_label" className="field-label">Role</span>
            <input type="hidden" name="role" value={role} />
            <div className="chips" role="radiogroup" aria-labelledby="invite_role_label">
              {ROLE_OPTIONS.map(r => (
                <button key={r.value} type="button" role="radio" aria-checked={role === r.value}
                  onClick={() => setRole(r.value)} className={`chip ${role === r.value ? 'chip-on' : ''}`}>
                  {r.label}
                </button>
              ))}
            </div>
            <p className="page-sub mt-2.5">
              {ROLE_OPTIONS.find(r => r.value === role)?.desc} You can change what each person sees after inviting them.
            </p>
          </div>
          <div className="flex flex-col-reverse md:flex-row md:justify-end gap-3">
            <button type="button" onClick={() => setIsOpen(false)} disabled={saving} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? 'Sending…' : 'Send invite'}
            </button>
          </div>
        </form>
      )}
    </SettingsRow>
  )
}
