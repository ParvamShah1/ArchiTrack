'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { applySalespersonMatch } from '@/app/actions/salespersons'
import { ChevronDown, ChevronUp } from 'lucide-react'
import SettingsRow from './settings-row'

// Settings → Salespersons → "Match old entries".
// Before the salesperson list existed, names were typed by hand ("RAJ",
// "Nimit bhai", "Parin / Chintan"). Here the owner says who each spelling
// means. Saving only links the matching sites/challans (salesperson_ids);
// the typed text on them is never changed, and a match can be changed later.

const PAGE = 30
const NONE = ''
const IGNORE = '__ignore__'

const selectClass = 'field field-sm'

const norm = (s) => (s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
const HONORIFICS = new Set(['bhai', 'bhau', 'sir', 'ji', 'seth', 'sheth', 'mr', 'mrs', 'ms'])
const stripHonorifics = (s) => norm(s).split(' ').filter(w => !HONORIFICS.has(w)).join(' ')

// Guess who a spelling means: split "Parin / Chintan", "N+HS" into parts and
// match each part to a salesperson by full name, first name or initials.
function suggest(spelling, salespersons) {
  const active = salespersons.filter(s => s.is_active)
  const parts = spelling.split(/\s*(?:\/|\+|&|,|\band\b)\s*/i).map(stripHonorifics).filter(Boolean)
  if (parts.length === 0 || parts.length > 2) return null
  const ids = []
  for (const part of parts) {
    const hits = active.filter(s => {
      const n = stripHonorifics(s.name)
      const words = n.split(' ')
      const initials = words.map(w => w[0]).join('')
      return n === part || words[0] === part || (part.length >= 2 && words.length > 1 && initials === part)
    })
    if (hits.length !== 1) return null
    ids.push(hits[0].id)
  }
  if (new Set(ids).size !== ids.length) return null
  return ids
}

function MatchRow({ row, salespersons, onSaved }) {
  const saved = row.ignored ? 'ignored' : row.matched_ids?.length ? 'matched' : null
  const initial = row.ignored
    ? [IGNORE, NONE]
    : row.matched_ids?.length
      ? [row.matched_ids[0], row.matched_ids[1] || NONE]
      : row.suggestion
        ? [row.suggestion[0], row.suggestion[1] || NONE]
        : [NONE, NONE]
  const [a, setA] = useState(initial[0])
  const [b, setB] = useState(initial[1])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    setBusy(true)
    setError('')
    const ignored = a === IGNORE
    const ids = ignored ? [] : [a, b].filter(Boolean)
    const result = await applySalespersonMatch(row.spelling, ids, ignored)
    setBusy(false)
    if (result?.error) return setError(result.error)
    onSaved(row.spelling, { ids, ignored })
  }

  const active = salespersons.filter(s => s.is_active || s.id === a || s.id === b)
  const total = row.site_count + row.challan_count

  return (
    <li className="py-3.5">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="row-title">{row.variants.slice(0, 3).map(v => `“${v}”`).join(', ')}</span>
        {row.variants.length > 3 && <span className="row-sub">+{row.variants.length - 3} more spellings</span>}
        <span className="row-sub tabular-nums">
          {row.challan_count > 0 && `${row.challan_count} challan${row.challan_count === 1 ? '' : 's'}`}
          {row.challan_count > 0 && row.site_count > 0 && ' · '}
          {row.site_count > 0 && `${row.site_count} site${row.site_count === 1 ? '' : 's'}`}
          {saved && row.unlinked_count > 0 && row.unlinked_count < total && ` · ${row.unlinked_count} new since last match`}
        </span>
        {row.suggestion && !saved && (
          <span className="text-[15px] status-ok">Suggested</span>
        )}
      </div>
      <div className="mt-2.5 grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-2">
        <select value={a} onChange={(e) => { setA(e.target.value); if (e.target.value === IGNORE) setB(NONE) }} className={selectClass} aria-label="Salesperson">
          <option value={NONE}>Who is this?</option>
          {active.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          <option value={IGNORE}>Not a salesperson</option>
        </select>
        <select value={b} onChange={(e) => setB(e.target.value)} disabled={!a || a === IGNORE} className={selectClass} aria-label="Second salesperson">
          <option value={NONE}>Second person (optional)</option>
          {active.filter(s => s.id !== a).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <button type="button" onClick={save} disabled={busy || !a}
          className="btn btn-primary btn-sm h-11">
          {busy ? 'Saving…' : saved ? 'Update' : 'Save'}
        </button>
      </div>
      {error && <p role="alert" className="text-[15px] status-bad mt-1.5">{error}</p>}
    </li>
  )
}

export default function SalespersonMatcher({ spellings = [], salespersons = [], loadError = null }) {
  const router = useRouter()
  const [rows, setRows] = useState(spellings)
  const [shown, setShown] = useState(PAGE)
  const [showMatched, setShowMatched] = useState(false)
  const [bulk, setBulk] = useState(null) // { done, total }
  const [notice, setNotice] = useState('')

  const withSuggestions = useMemo(
    () => rows.map(r => ({ ...r, suggestion: suggest(r.spelling, salespersons) })),
    [rows, salespersons]
  )

  // To review: still has unlinked records and isn't marked "not a salesperson"
  const toReview = withSuggestions
    .filter(r => r.unlinked_count > 0 && !r.ignored)
    .sort((x, y) => y.unlinked_count - x.unlinked_count)
  const matched = withSuggestions
    .filter(r => (r.matched_ids?.length || r.ignored) && !(r.unlinked_count > 0 && !r.ignored))
    .sort((x, y) => (y.site_count + y.challan_count) - (x.site_count + x.challan_count))
  const suggestedNow = toReview.filter(r => r.suggestion && !r.matched_ids?.length)
  const recordsLeft = toReview.reduce((n, r) => n + r.unlinked_count, 0)

  function markSaved(spelling, { ids, ignored }) {
    setRows(prev => prev.map(r => r.spelling === spelling
      ? { ...r, matched_ids: ids, ignored, unlinked_count: ignored ? r.unlinked_count : 0 }
      : r))
  }

  async function applyAllSuggestions() {
    if (!confirm(`Link ${suggestedNow.length} suggested spelling${suggestedNow.length === 1 ? '' : 's'} to the salesperson shown? You can change any of them later.`)) return
    setNotice('')
    setBulk({ done: 0, total: suggestedNow.length })
    let failed = 0
    for (let i = 0; i < suggestedNow.length; i++) {
      const r = suggestedNow[i]
      const result = await applySalespersonMatch(r.spelling, r.suggestion, false)
      if (result?.error) failed++
      else markSaved(r.spelling, { ids: r.suggestion, ignored: false })
      setBulk({ done: i + 1, total: suggestedNow.length })
    }
    setBulk(null)
    setNotice(failed ? `Done, but ${failed} couldn't be saved. Try those one by one.` : 'Suggestions saved.')
    router.refresh()
  }

  if (salespersons.length === 0) {
    return (
      <SettingsRow title="Match old names" hint="Link names typed before you had a salesperson list.">
        <p className="muted">Add your salespersons above first, then match the old typed names to them here.</p>
      </SettingsRow>
    )
  }

  return (
    <SettingsRow
      title="Match old names"
      hint="Names typed by hand before this list existed. Say who each one is and their old sites and challans count in the statistics. The typed text on them is never changed, and you can change a match any time."
    >
      {loadError && <p role="alert" className="status-bad mb-2">Couldn&apos;t load old entries: {loadError}</p>}

      {toReview.length === 0 ? (
        <p className="status-ok">All old names are matched.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <p className="muted tabular-nums flex-1 min-w-[200px]">
            <span className="font-semibold text-neutral-950 dark:text-neutral-50">{toReview.length}</span> spellings to review, covering {recordsLeft.toLocaleString('en-IN')} records.
          </p>
          {suggestedNow.length > 0 && (
            <button type="button" onClick={applyAllSuggestions} disabled={!!bulk}
              className="btn btn-secondary w-full md:w-auto">
              {bulk ? `Saving ${bulk.done}/${bulk.total}…` : `Save all ${suggestedNow.length} suggestions`}
            </button>
          )}
        </div>
      )}
      {notice && <p role="status" className="status-ok mb-2">{notice}</p>}

      {toReview.length > 0 && <ul className="list-card">
        {toReview.slice(0, shown).map(r => (
          <MatchRow key={r.spelling + (r.matched_ids || []).join() + (r.suggestion || []).join()} row={r} salespersons={salespersons} onSaved={markSaved} />
        ))}
      </ul>}
      {toReview.length > shown && (
        <button type="button" onClick={() => setShown(n => n + PAGE)}
          className="btn btn-secondary w-full mt-3 tabular-nums">
          Show more ({toReview.length - shown} left)
        </button>
      )}

      {matched.length > 0 && (
        <div className="mt-5">
          <button type="button" onClick={() => setShowMatched(v => !v)}
            aria-expanded={showMatched}
            className="btn btn-ghost btn-sm h-11 -ml-3 tabular-nums">
            {showMatched ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            Already matched ({matched.length})
          </button>
          {showMatched && (
            <ul className="list-card mt-1">
              {matched.map(r => (
                <MatchRow key={r.spelling + (r.matched_ids || []).join() + r.ignored} row={r} salespersons={salespersons} onSaved={markSaved} />
              ))}
            </ul>
          )}
        </div>
      )}
    </SettingsRow>
  )
}
