'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { applySalespersonMatch } from '@/app/actions/salespersons'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { SubScreen, SOFT_BUTTON } from './settings-view'

// Settings → Salespersons → "Match old entries".
// Before the salesperson list existed, names were typed by hand ("RAJ",
// "Nimit bhai", "Parin / Chintan"). Here the owner says who each spelling
// means. Saving only links the matching sites/challans (salesperson_ids);
// the typed text on them is never changed, and a match can be changed later.

const PAGE = 30
const NONE = ''
const IGNORE = '__ignore__'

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

  const names = row.variants.slice(0, 3).map(v => `“${v}”`).join(', ') + (row.variants.length > 3 ? ` +${row.variants.length - 3} more spellings` : '')
  const counts = [
    row.challan_count > 0 && `${row.challan_count} challan${row.challan_count === 1 ? '' : 's'}`,
    row.site_count > 0 && `${row.site_count} site${row.site_count === 1 ? '' : 's'}`,
    saved && row.unlinked_count > 0 && row.unlinked_count < total && `${row.unlinked_count} new since last match`,
  ].filter(Boolean).join(', ')
  // What is already saved needs no button until it is changed (or has new records)
  const changed = a !== initial[0] || b !== initial[1]
  const canSave = !!a && (!saved || changed || (row.unlinked_count > 0 && !row.ignored))

  return (
    <li className="flex flex-col gap-2.5">
      <h3 className="section-title [overflow-wrap:anywhere]">
        {names}{counts && `, ${counts}`}
        {row.suggestion && !saved && <span className="status-ok"> Suggested</span>}
      </h3>
      <div className="chips" role="radiogroup" aria-label={`Who is ${names}?`}>
        {active.map(s => (
          <button key={s.id} type="button" role="radio" aria-checked={a === s.id} className={`chip ${a === s.id ? 'chip-on' : ''}`}
            onClick={() => { setA(s.id); if (b === s.id) setB(NONE) }}>
            {s.name}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={a === IGNORE} className={`chip ${a === IGNORE ? 'chip-on' : ''}`}
          onClick={() => { setA(IGNORE); setB(NONE) }}>
          Not a salesperson
        </button>
      </div>
      {((a && a !== IGNORE) || canSave) && (
        <div className="flex gap-2">
          {a && a !== IGNORE && (
            <select value={b} onChange={(e) => setB(e.target.value)} className="field field-sm flex-1 min-w-0 md:max-w-xs" aria-label="Second salesperson">
              <option value={NONE}>Second person (optional)</option>
              {active.filter(s => s.id !== a).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          {canSave && (
            <button type="button" onClick={save} disabled={busy} className="btn btn-primary btn-sm h-11 shrink-0">
              {busy ? 'Saving…' : saved ? 'Update' : 'Save'}
            </button>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-[15px] max-md:text-[13px] status-bad">{error}</p>}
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

  return (
    <SubScreen name="match" title="Match old names" search>
      <p className="muted">
        Link names typed before you had a salesperson list. The typed text never changes, and you can change a match any time.
      </p>
      {loadError && <p role="alert" className="status-bad">Couldn&apos;t load old entries: {loadError}</p>}

      {salespersons.length === 0 ? (
        <p className="muted">Add your salespersons first, then match the old names to them here.</p>
      ) : (
        <>
          {toReview.length === 0 ? (
            <p className="status-ok">All old names are matched.</p>
          ) : (
            <p className="muted tabular-nums">
              {toReview.length} {toReview.length === 1 ? 'name' : 'names'} to match, on {recordsLeft.toLocaleString('en-IN')} {recordsLeft === 1 ? 'record' : 'records'}.
            </p>
          )}
          {notice && <p role="status" className="status-ok">{notice}</p>}

          {toReview.length > 0 && (
            <ul className="flex flex-col gap-5">
              {toReview.slice(0, shown).map(r => (
                <MatchRow key={r.spelling + (r.matched_ids || []).join() + (r.suggestion || []).join()} row={r} salespersons={salespersons} onSaved={markSaved} />
              ))}
            </ul>
          )}
          {toReview.length > shown && (
            <button type="button" onClick={() => setShown(n => n + PAGE)} className={`${SOFT_BUTTON} tabular-nums`}>
              Show more ({toReview.length - shown} left)
            </button>
          )}
          {suggestedNow.length > 0 && (
            <button type="button" onClick={applyAllSuggestions} disabled={!!bulk} className="btn btn-primary w-full md:w-auto md:self-start h-14 max-md:h-[46px] text-[19px] max-md:text-[15px]">
              {bulk ? `Saving ${bulk.done}/${bulk.total}…` : `Save all ${suggestedNow.length} suggestions`}
            </button>
          )}

          {matched.length > 0 && (
            <>
              <button type="button" onClick={() => setShowMatched(v => !v)}
                aria-expanded={showMatched}
                className="btn btn-secondary self-start tabular-nums">
                {showMatched ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                Already matched ({matched.length})
              </button>
              {showMatched && (
                <ul className="flex flex-col gap-5">
                  {matched.map(r => (
                    <MatchRow key={r.spelling + (r.matched_ids || []).join() + r.ignored} row={r} salespersons={salespersons} onSaved={markSaved} />
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </SubScreen>
  )
}
