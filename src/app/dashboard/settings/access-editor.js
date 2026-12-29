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
    .filter(m => (!m.feature || isFeatureEnabled(tenant, m.feature)) && (!m.paidModule || tenant?.modules?.includes(m.paidModule)))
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

  const box = 'w-5 h-5 rounded accent-[var(--color-brand)] disabled:opacity-40'

  return (
    <Modal onClose={onClose} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl w-full max-w-2xl max-h-[92dvh] flex flex-col">
      <div className="flex items-start justify-between gap-3 p-5 sm:p-6 border-b border-neutral-200 dark:border-neutral-800">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">Access</h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 truncate">{member.email}</p>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Starts from the <b>{roleName}</b> role. Tick what this person can see and do.
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close"
          className="inline-flex items-center justify-center w-11 h-11 -m-2 text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 rounded-lg flex-shrink-0">
          <X size={18} />
        </button>
      </div>

      <div className="overflow-y-auto p-5 sm:p-6 space-y-3">
        {modules.map(m => {
          const columns = PERMISSION_COLUMNS.map(c => ({ ...c, p: m.permissions.find(p => p.col === c.key) })).filter(c => c.p)
          const extras = m.permissions.filter(p => !p.col)
          return (
            <section key={m.key} className="border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
              <h3 className="font-semibold mb-2">{m.label}</h3>

              <div className="flex flex-wrap gap-x-2 gap-y-1">
                {columns.map(({ key, label, p }) => {
                  const locked = lockedReason(m, p)
                  // A column that means something specific here says so (e.g. Salespersons)
                  const text = m.permissions.length <= 2 ? p.label : label
                  return (
                    <label key={key} title={locked || p.hint || p.label}
                      className={`inline-flex items-center gap-2 min-h-[44px] pr-4 text-sm ${locked ? 'opacity-50' : 'cursor-pointer'}`}>
                      <input type="checkbox" className={box} checked={!!effective[p.key]} disabled={!!locked || saving}
                        onChange={() => toggle(p.key)} aria-label={`${m.label}: ${p.label}`} />
                      <span>{text}</span>
                      {effective[p.key] !== roleDefault(member.role, p.key) && <Changed />}
                    </label>
                  )
                })}
              </div>

              {extras.length > 0 && (
                <div className="mt-2 pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-0.5">
                  {extras.map(p => {
                    const locked = lockedReason(m, p)
                    return (
                      <label key={p.key} title={locked || undefined}
                        className={`flex items-start gap-3 min-h-[44px] py-2 text-sm ${locked ? 'opacity-50' : 'cursor-pointer'}`}>
                        <input type="checkbox" className={`${box} mt-0.5 flex-shrink-0`} checked={!!effective[p.key]} disabled={!!locked || saving}
                          onChange={() => toggle(p.key)} aria-label={`${m.label}: ${p.label}`} />
                        <span className="min-w-0">
                          <span>{p.label}</span>
                          {effective[p.key] !== roleDefault(member.role, p.key) && <Changed />}
                          {(locked || p.hint) && (
                            <span className="block text-xs text-neutral-500 dark:text-neutral-400">{locked || p.hint}</span>
                          )}
                        </span>
                      </label>
                    )
                  })}
                </div>
              )}
            </section>
          )
        })}
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          Settings (business details, team and access) always stay with the owner.
        </p>
      </div>

      <div className="p-5 sm:p-6 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex items-center gap-2 flex-1 min-w-[180px] text-sm text-neutral-500 dark:text-neutral-400">
            <span>{changedCount === 0 ? `Same as ${roleName}` : `${changedCount} ${changedCount === 1 ? 'change' : 'changes'} from ${roleName}`}</span>
            {changedCount > 0 && (
              <button type="button" disabled={saving} onClick={() => setValues(startValues(member.role, null))}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-2 font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg disabled:opacity-40">
                <RotateCcw size={15} /> Reset
              </button>
            )}
          </div>
          <div className="flex gap-3 w-full sm:w-auto">
            <button type="button" onClick={onClose} disabled={saving}
              className="flex-1 sm:flex-none min-h-[44px] px-4 bg-neutral-200 dark:bg-neutral-700 hover:bg-neutral-300 dark:hover:bg-neutral-600 rounded-xl font-medium disabled:opacity-50">
              Cancel
            </button>
            <button type="button" onClick={save} disabled={saving}
              className="flex-1 sm:flex-none min-h-[44px] px-5 bg-brand text-brand-contrast hover:bg-brand-dark rounded-xl font-medium disabled:opacity-50">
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
    <span className="ml-1.5 align-middle text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
      changed
    </span>
  )
}
