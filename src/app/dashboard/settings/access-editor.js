'use client'

import { useMemo, useState } from 'react'
import { updateTeamMemberAccess } from '@/app/actions/team'
import { isFeatureEnabled, hasWholesaleFeature } from '@/lib/features'
import { SwitchRow } from './switch'
import { SAVE_BUTTON, PAIR_BUTTON } from './settings-view'
import {
  PERMISSION_MODULES, PERMISSION_KEYS, roleDefault, resolvePermissions,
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
 * Settings → Team → one person: what they may see and do, module by module.
 * Starts from their role; the owner flips switches, then saves. Only modules that
 * are switched on for the business are listed.
 */
export default function AccessEditor({ member, tenant, onSaved }) {
  const [values, setValues] = useState(() => startValues(member.role, member.permissions))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // What they would actually get: a module's View off (or a missing ledger)
  // switches the boxes that depend on it off
  const effective = useMemo(() => resolvePermissions(member.role, values), [member.role, values])
  const roleName = ROLE_LABEL[member.role] || member.role

  const modules = useMemo(() => [...PERMISSION_MODULES]
    // Challans first: what most staff do all day
    .sort((a, b) => (b.key === 'challans') - (a.key === 'challans'))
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

  /** Why a switch can't be turned on right now, or null. */
  function lockedReason(m, p) {
    const view = m.permissions.find(x => x.col === 'view')
    if (view && p !== view && !p.independent && !effective[view.key]) return `Switch on "${view.label}" first`
    if (p.needs && !effective[p.needs]) return 'Switch on the payment ledger first'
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

  const [picked, setPicked] = useState(null)
  const current = modules.find(m => m.key === picked) || modules[0]

  return (
    <>
      <section className="flex flex-col gap-2.5">
        <h3 className="section-title">What they can do in</h3>
        <div className="chips" role="group" aria-label="Section">
          {modules.map(m => (
            <button key={m.key} type="button" className="chip" aria-pressed={m.key === current?.key} onClick={() => setPicked(m.key)}>
              {m.label}
            </button>
          ))}
        </div>
      </section>

      {current?.permissions.map(p => {
        const locked = lockedReason(current, p)
        const changed = effective[p.key] !== roleDefault(member.role, p.key)
        return (
          <SwitchRow
            key={p.key}
            title={p.label}
            hint={[locked || p.hint, changed && `Changed from ${roleName}`].filter(Boolean).join('. ') || null}
            checked={!!effective[p.key]}
            disabled={!!locked || saving}
            onChange={() => toggle(p.key)}
          />
        )
      })}

      <p className="muted tabular-nums">
        {changedCount === 0 ? `Same as ${roleName}.` : `${changedCount} ${changedCount === 1 ? 'change' : 'changes'} from ${roleName}.`} Settings and team always stay with the owner.
      </p>
      {error && <p role="alert" className="status-bad">{error}</p>}

      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" disabled={saving || changedCount === 0} onClick={() => setValues(startValues(member.role, null))} className={PAIR_BUTTON}>
          Reset to {roleName}
        </button>
      </div>
      <button type="button" onClick={save} disabled={saving} className={SAVE_BUTTON}>
        {saving ? 'Saving…' : 'Save access'}
      </button>
    </>
  )
}
