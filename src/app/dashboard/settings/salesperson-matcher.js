'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { applySalespersonMatch } from '@/app/actions/salespersons'
import { Sparkles, ChevronDown, ChevronUp } from 'lucide-react'
import SettingsRow from './settings-row'

// Settings → Salespersons → "Match old entries".
// Before the salesperson list existed, names were typed by hand ("RAJ",
// "Nimit bhai", "Parin / Chintan"). Here the owner says who each spelling
// means. Saving only links the matching sites/challans (salesperson_ids);
// the typed text on them is never changed, and a match can be changed later.

const PAGE = 30
const NONE = ''
const IGNORE = '__ignore__'

const selectClass = 'w-full px-3 py-2.5 text-base sm:text-sm bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand'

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
    <li className="py-3">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="font-semibold text-neutral-900 dark:text-neutral-100">{row.variants.slice(0, 3).join(', ')}</span>
        {row.variants.length > 3 && <span className="text-xs text-neutral-500">+{row.variants.length - 3} more spellings</span>}
        <span className="text-xs text-neutral-500 dark:text-neutral-400">
          {row.challan_count > 0 && `${row.challan_count} challan${row.challan_count === 1 ? '' : 's'}`}
          {row.challan_count > 0 && row.site_count > 0 && ' · '}
          {row.site_count > 0 && `${row.site_count} site${row.site_count === 1 ? '' : 's'}`}
          {saved && row.unlinked_count > 0 && row.unlinked_count < total && ` · ${row.unlinked_count} new since last match`}
        </span>
        {row.suggestion && !saved && (
          <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-brand/10 text-brand">
            <Sparkles size={11} /> Suggested
          </span>
        )}
      </div>
      <div className="mt-2 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
        <select value={a} onChange={(e) => { setA(e.target.value); if (e.target.value === IGNORE) setB(NONE) }} className={selectClass} aria-label="Salesperson">
          <option value={NONE}>— Who is this? —</option>
          {active.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          <option value={IGNORE}>Not a salesperson</option>
        </select>
        <select value={b} onChange={(e) => setB(e.target.value)} disabled={!a || a === IGNORE} className={`${selectClass} disabled:opacity-50`} aria-label="Second salesperson">
          <option value={NONE}>— Second person (optional) —</option>
          {active.filter(s => s.id !== a).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <button type="button" onClick={save} disabled={busy || !a}
          className="px-4 min-h-[44px] bg-brand text-brand-contrast hover:bg-brand-dark rounded-lg font-medium text-sm disabled:opacity-50">
          {busy ? 'Saving…' : saved ? 'Update' : 'Save'}
        </button>
      </div>
      {error && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{error}</p>}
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
    setNotice(failed ? `Done, but ${failed} couldn't be saved — try those one by one.` : 'Suggestions saved.')
    router.refresh()
  }

  if (salespersons.length === 0) {
    return (
      <SettingsRow title="Match old entries" hint="Link names typed before the salesperson list existed.">
        <p className="text-sm text-neutral-500 dark:text-neutral-400">Add your salespersons above first, then match the old typed names to them here.</p>
      </SettingsRow>
    )
  }

  return (
    <SettingsRow
      title="Match old entries"
      hint="Names typed by hand before this list existed. Say who each one is and their old sites and challans count in the statistics. The typed text on them is never changed, and you can change a match any time."
    >
      {loadError && <p className="text-sm text-red-600 dark:text-red-400 mb-2">Couldn&apos;t load old entries: {loadError}</p>}

      {toReview.length === 0 ? (
        <p className="text-sm text-emerald-700 dark:text-emerald-400">All old entries are matched.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3 mb-2">
          <p className="text-sm text-neutral-600 dark:text-neutral-300 flex-1 min-w-[200px]">
            <span className="font-semibold">{toReview.length}</span> spellings to review, covering {recordsLeft.toLocaleString('en-IN')} records.
          </p>
          {suggestedNow.length > 0 && (
            <button type="button" onClick={applyAllSuggestions} disabled={!!bulk}
              className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl bg-brand/10 text-brand border border-brand/20 hover:bg-brand/15 text-sm font-medium disabled:opacity-60">
              <Sparkles size={16} />
              {bulk ? `Saving ${bulk.done}/${bulk.total}…` : `Save all ${suggestedNow.length} suggestions`}
            </button>
          )}
        </div>
      )}
      {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400 mb-2">{notice}</p>}

      <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
        {toReview.slice(0, shown).map(r => (
          <MatchRow key={r.spelling + (r.matched_ids || []).join() + (r.suggestion || []).join()} row={r} salespersons={salespersons} onSaved={markSaved} />
        ))}
      </ul>
      {toReview.length > shown && (
        <button type="button" onClick={() => setShown(n => n + PAGE)}
          className="mt-2 w-full min-h-[44px] rounded-xl border border-neutral-200 dark:border-neutral-800 text-sm text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-white/5">
          Show more ({toReview.length - shown} left)
        </button>
      )}

      {matched.length > 0 && (
        <div className="mt-6">
          <button type="button" onClick={() => setShowMatched(v => !v)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-700 dark:text-neutral-300 min-h-[44px]">
            {showMatched ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            Already matched ({matched.length})
          </button>
          {showMatched && (
            <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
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
