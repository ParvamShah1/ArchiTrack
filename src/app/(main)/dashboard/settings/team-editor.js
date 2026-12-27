'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { inviteTeamMember, updateTeamMemberRole, removeTeamMember, resendTeamInvite } from '@/app/actions/team'
import SettingsRow from './settings-row'
import AccessEditor from './access-editor'
import { useSettingsView, SubScreen, ItemRow, SAVE_BAR, SAVE_BUTTON, SOFT_DANGER } from './settings-view'
import { hasCustomAccess } from '@/lib/permissions'

const ROLE_OPTIONS = [
  { value: 'staff', label: 'Staff', desc: 'Staff do day-to-day work: no money pages and no deleting.' },
  { value: 'viewer', label: 'Viewer', desc: 'Viewers can add new records but not edit or delete them. No money pages, and they can only look at stock.' },
]
// Managers are set by ArchiTrack support; shown so their row reads correctly
const MANAGER_OPTION = { value: 'manager', label: 'Manager' }

export default function TeamEditor({ members = [], loadError = null, tenant = null }) {
  const router = useRouter()
  const { view, open, close } = useSettingsView()
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [notice, setNotice] = useState('')
  const [role, setRole] = useState('staff')
  const [email, setEmail] = useState('')
  const shown = members.find(m => m.role !== 'owner' && view === `member-${m.id}`) || null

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
    setEmail('')
    setRole('staff')
    close()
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
    else { close(); router.refresh() }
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

  const roleOptions = (m) => (m.role === 'manager' ? [MANAGER_OPTION, ...ROLE_OPTIONS] : ROLE_OPTIONS)

  return (
    <>
      <SettingsRow>
        {loadError && (
          <p role="alert" className="status-bad">Couldn&apos;t load your team: {loadError}</p>
        )}
        {notice && <p role="status" className="status-ok">{notice}</p>}

        {members.length > 0 && (
          <div className="list-card">
            {members.map(m => {
              const isOwner = m.role === 'owner'
              const notes = [
                m.is_you && 'You',
                m.invite_pending && <span key="p" className="status-warn">Invite pending</span>,
                !isOwner && hasCustomAccess(m.role, m.permissions) && 'Custom access',
              ].filter(Boolean)
              return (
                <ItemRow
                  key={m.id} title={m.email} value={roleWord(m.role)} disabled={busyId === m.id}
                  sub={notes.length > 0 ? notes.map((n, i) => <span key={i}>{i > 0 && ', '}{n}</span>) : null}
                  onClick={isOwner ? undefined : () => { setNotice(''); open(`member-${m.id}`) }}
                />
              )
            })}
          </div>
        )}
      </SettingsRow>

      {/* One person: role, access, remove */}
      {shown && (
        <SubScreen name={`member-${shown.id}`} title={shown.email.split('@')[0]} sub={shown.email} search>
          {notice && <p role="status" className="status-ok">{notice}</p>}
          {shown.invite_pending && (
            <div className="card flex items-center justify-between gap-3 px-4 py-2 min-h-[60px] max-md:min-h-[54px]">
              <span className="status-warn">Invite pending</span>
              <button type="button" onClick={() => handleResend(shown)} disabled={busyId === shown.id} className="btn btn-secondary btn-sm h-11">Send again</button>
            </div>
          )}

          <section className="flex flex-col gap-2.5">
            <h3 id="member_role_label" className="section-title">Role</h3>
            <div className="chips" role="radiogroup" aria-labelledby="member_role_label">
              {roleOptions(shown).map(r => (
                <button key={r.value} type="button" role="radio" aria-checked={shown.role === r.value} disabled={busyId === shown.id}
                  onClick={() => handleRoleChange(shown, r.value)} className={`chip disabled:opacity-50 ${shown.role === r.value ? 'chip-on' : ''}`}>
                  {r.label}
                </button>
              ))}
            </div>
          </section>

          <AccessEditor
            // Starts again when the role or the saved access changes
            key={`${shown.id}|${shown.role}|${JSON.stringify(shown.permissions || null)}`}
            member={shown}
            tenant={tenant}
            onSaved={() => {
              setNotice(`Access saved for ${shown.email}. It applies the next time they open a page.`)
              close()
              router.refresh()
            }}
          />

          <button type="button" onClick={() => handleRemove(shown)} disabled={busyId === shown.id} className={SOFT_DANGER}>
            Remove from team
          </button>
        </SubScreen>
      )}

      <SubScreen name="add" title="Invite member">
        <form onSubmit={handleInvite} className="flex flex-col gap-4">
          <div>
            <label htmlFor="invite_email" className="field-label">Email</label>
            <input id="invite_email" name="email" type="email" required autoComplete="off" placeholder="staff@example.com"
              value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
          </div>
          <div className="flex flex-col gap-2.5">
            <span id="invite_role_label" className="section-title">Role</span>
            <input type="hidden" name="role" value={role} />
            <div className="chips" role="radiogroup" aria-labelledby="invite_role_label">
              {ROLE_OPTIONS.map(r => (
                <button key={r.value} type="button" role="radio" aria-checked={role === r.value}
                  onClick={() => setRole(r.value)} className={`chip ${role === r.value ? 'chip-on' : ''}`}>
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          <p className="muted">
            {ROLE_OPTIONS.find(r => r.value === role)?.desc} You can change what each person sees after inviting them.
          </p>
          <div className={SAVE_BAR}>
            <button type="submit" disabled={saving || !email.trim()} className={SAVE_BUTTON}>
              {saving ? 'Sending…' : 'Send invite'}
            </button>
          </div>
        </form>
      </SubScreen>
    </>
  )
}
