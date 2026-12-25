'use client'

import { useMemo, useState } from 'react'
import { X, RotateCcw } from 'lucide-react'
import Modal from '@/components/modal'
import { updateTeamMemberAccess } from '@/app/actions/team'
import { isFeatureEnabled, hasWholesaleFeature } from '@/lib/features'
import {
  PERMISSION_MODULES, PERMISSION_COLUMNS, PERMISSION_KEYS, roleDefault, resolvePermissions,
} from '@/lib/permissions'

const ROLE_LABEL = { manager: 'Manager', staff: 'Staff', viewer: 'Viewer' }

// What the member's role allows with nothing custom, then their saved changes on top
function startValues(role, overrides) {
  const out = {}
  for (const key of PERMISSION_KEYS) {
    out[key] = typeof overrides?.[key] === 'boolean' ? overrides[key] : roleDefault(role, key)
  }
  return out
}

/**
 * Settings → Team → Access: what one member may see and do, module by module.
 * Starts from their role; the owner ticks or unticks boxes. Only modules that
 * are switched on for the business are listed.
 */
export default function AccessEditor({ member, tenant, onClose, onSaved }) {
  const [values, setValues] = useState(() => startValues(member.role, member.permissions))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // What they would actually get: a module's View off (or a missing ledger)
  // switches the boxes that depend on it off
  const effective = useMemo(() => resolvePermissions(member.role, values), [member.role, values])
  const roleName = ROLE_LABEL[member.role] || member.role

  const modules = useMemo(() => PERMISSION_MODULES
    .filter(m => !m.feature || isFeatureEnabled(tenant, m.feature))
    .map(m => ({
      ...m,
      permissions: m.permissions.filter(p =>
        (!p.feature || isFeatureEnabled(tenant, p.feature)) && (!p.wholesale || hasWholesaleFeature(tenant))),
    })), [tenant])

  const visibleKeys = modules.flatMap(m => m.permissions.map(p => p.key))
  const changedCount = visibleKeys.filter(k => effective[k] !== roleDefault(member.role, k)).length

  function toggle(key) {
    setValues(v => ({ ...v, [key]: !v[key] }))
  }

  /** Why a box can't be ticked right now, or null. */
  function lockedReason(m, p) {
    const view = m.permissions.find(x => x.col === 'view')
    if (view && p !== view && !p.independent && !effective[view.key]) return `Tick View for ${m.label} first`
    if (p.needs && !effective[p.needs]) return 'Tick the ledger first'
    return null
  }

  async function save() {
    setSaving(true)
    setError('')
    // Save what they effectively get, so a box hidden behind an unticked View
    // doesn't come back by surprise later
    const result = await updateTeamMemberAccess(member.id, effective)
    setSaving(false)
    if (result?.error) return setError(result.error)
    onSaved?.()
  }

  const box = 'w-6 h-6 shrink-0 rounded accent-neutral-950 dark:accent-neutral-50 disabled:opacity-40'

  return (
    <Modal onClose={onClose} panelClassName="bg-neutral-50 dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50 border border-neutral-200 dark:border-neutral-800 rounded-[22px] w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden">
      <div className="flex items-start justify-between gap-3 px-4 py-4 md:px-6 md:py-5 bg-white dark:bg-neutral-900 border-b border-neutral-100 dark:border-neutral-800">
        <div className="min-w-0">
          <h2 className="text-[22px] font-semibold leading-tight">Access</h2>
          <p className="page-sub break-all">{member.email}</p>
          <p className="page-sub mt-1">
            Starts from the <b>{roleName}</b> role. Tick what this person can see and do.
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close"
          className="btn-icon-plain -mr-2 -mt-1">
          <X size={22} />
        </button>
      </div>

      <div className="overflow-y-auto px-4 py-4 md:px-6 md:py-5 flex flex-col gap-5">
        {modules.map(m => {
          const columns = PERMISSION_COLUMNS.map(c => ({ ...c, p: m.permissions.find(p => p.col === c.key) })).filter(c => c.p)
          const extras = m.permissions.filter(p => !p.col)
          return (
            <section key={m.key} className="flex flex-col gap-2">
              <h3 className="section-title">{m.label}</h3>
              <div className="card px-4 py-1.5">

              <div className="flex flex-wrap gap-x-3">
                {columns.map(({ key, label, p }) => {
                  const locked = lockedReason(m, p)
                  // A column that means something specific here says so (e.g. Salespersons)
                  const text = m.permissions.length <= 2 ? p.label : label
                  return (
                    <label key={key} title={locked || p.hint || p.label}
                      className={`inline-flex items-center gap-2.5 min-h-[48px] pr-3 text-[17px] font-semibold ${locked ? 'opacity-50' : 'cursor-pointer'}`}>
                      <input type="checkbox" className={box} checked={!!effective[p.key]} disabled={!!locked || saving}
                        onChange={() => toggle(p.key)} aria-label={`${m.label}: ${p.label}`} />
                      <span>{text}</span>
                      {effective[p.key] !== roleDefault(member.role, p.key) && <Changed />}
                    </label>
                  )
                })}
              </div>

              {extras.length > 0 && (
                <div className="border-t border-neutral-100 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800">
                  {extras.map(p => {
                    const locked = lockedReason(m, p)
                    return (
                      <label key={p.key} title={locked || undefined}
                        className={`flex items-start gap-3 min-h-[48px] py-3 text-[17px] ${locked ? 'opacity-50' : 'cursor-pointer'}`}>
                        <input type="checkbox" className={`${box} mt-px`} checked={!!effective[p.key]} disabled={!!locked || saving}
                          onChange={() => toggle(p.key)} aria-label={`${m.label}: ${p.label}`} />
                        <span className="min-w-0">
                          <span className="font-semibold">{p.label}</span>
                          {effective[p.key] !== roleDefault(member.role, p.key) && <Changed />}
                          {(locked || p.hint) && (
                            <span className="block text-[15px] muted">{locked || p.hint}</span>
                          )}
                        </span>
                      </label>
                    )
                  })}
                </div>
              )}
              </div>
            </section>
          )
        })}
        <p className="text-[15px] muted">
          Settings (business details, team and access) always stay with the owner.
        </p>
      </div>

      <div className="px-4 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] md:px-6 md:py-4 bg-white dark:bg-neutral-900 border-t border-neutral-100 dark:border-neutral-800 flex flex-col gap-2.5">
        {error && <p role="alert" className="status-bad">{error}</p>}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex items-center gap-2 flex-1 min-w-[180px] text-[15px] muted tabular-nums">
            <span>{changedCount === 0 ? `Same as ${roleName}` : `${changedCount} ${changedCount === 1 ? 'change' : 'changes'} from ${roleName}`}</span>
            {changedCount > 0 && (
              <button type="button" disabled={saving} onClick={() => setValues(startValues(member.role, null))}
                className="btn btn-ghost btn-sm h-11">
                <RotateCcw size={18} /> Reset to {roleName}
              </button>
            )}
          </div>
          <div className="flex gap-3 w-full md:w-auto">
            <button type="button" onClick={onClose} disabled={saving}
              className="btn btn-secondary flex-1 md:flex-none">
              Cancel
            </button>
            <button type="button" onClick={save} disabled={saving}
              className="btn btn-primary flex-1 md:flex-none">
              {saving ? 'Saving…' : 'Save access'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

function Changed() {
  return (
    <span className="ml-1.5 text-[15px] status-warn">
      changed
    </span>
  )
}
