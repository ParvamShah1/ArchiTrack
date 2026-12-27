'use client'

// A search box with its results always in view (the phone's customer list, stock
// and site laminates). Takes the same options, and searches them the same way,
// as SearchableSelect (every typed word, in any order; `searchOnly` options stay
// hidden until something is typed).
//
// Keyboard: type, then up/down and Enter. Enter does nothing special until the
// user has typed or used the arrows, so tabbing through the form never picks.

import { useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'

const PAGE = 60

// Sizes are written 8×4 but typed 8x4
const plain = (text) => text.toLowerCase().replaceAll('×', 'x')

/** Options that fit what is typed; nothing typed: all but the `searchOnly` ones. */
export function matchOptions(options, query) {
  const q = plain(query.trim())
  if (!q) return options.filter(o => !o.searchOnly)
  return options.filter(o => {
    const label = plain(o.searchText ?? o.label)
    if (q.split(/\s+/).every(word => label.includes(word))) return true
    return label.replace(/\s+/g, '').includes(q.replace(/\s+/g, ''))
  })
}

export default function PickList({
  options,
  onPick,
  placeholder,
  // (option) → { title, sub, value, valueHint, action, photo, added }
  describe,
  // Show an Add / Added pill at the end of each row
  withAdd = false,
  // Extra first row (hidden while searching)
  lead = null,
  emptyText = 'No matches',
  // What to list before anything is typed (default: all options)
  browse = null,
  // Chips between the search box and the list, and the list's heading (both
  // hidden while searching)
  filters = null,
  listTitle = null,
}) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(-1)
  const [limit, setLimit] = useState(PAGE)
  const inputRef = useRef(null)
  const listRef = useRef(null)

  const q = query.trim().toLowerCase()
  const matches = !q && browse ? browse : matchOptions(options, query)
  const shown = matches.slice(0, limit)

  // Keep the row picked with the arrow keys in view
  useEffect(() => {
    const row = active >= 0 && listRef.current?.querySelector(`[data-index="${active}"]`)
    if (!row) return
    row.scrollIntoView({ block: 'nearest' })
  }, [active])

  function search(text) {
    setQuery(text)
    setLimit(PAGE)
    setActive(text.trim() ? 0 : -1)
  }

  function pick(option) {
    setActive(-1)
    onPick(option.value)
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      e.stopPropagation()
      const by = e.key === 'ArrowDown' ? 1 : -1
      setActive(i => Math.min(Math.max(i + by, 0), shown.length - 1))
    } else if (e.key === 'Enter' && (q || active >= 0)) {
      e.preventDefault()
      e.stopPropagation()
      if (shown[active]) {
        pick(shown[active])
        // Typing again starts a new search
        inputRef.current?.select()
      }
    } else if (e.key === 'Escape' && query) {
      e.preventDefault()
      e.stopPropagation()
      search('')
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <label className="search shrink-0">
        <Search size={20} className="shrink-0" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-label={placeholder}
          autoComplete="off"
        />
      </label>
      {!q && filters}
      {!q && listTitle && <h2 className="section-title -mb-1.5">{listTitle}</h2>}
      <div ref={listRef} className="list-card">
        {!q && lead}
        {shown.map((option, i) => {
          const row = describe(option)
          return (
            <button
              key={option.value}
              type="button"
              data-index={i}
              onClick={() => pick(option)}
              aria-label={withAdd ? `Add ${row.title}` : undefined}
              className={`flex items-center gap-3 w-full shrink-0 text-left ${withAdd ? 'min-h-[72px] max-md:min-h-[58px]' : 'min-h-[64px] max-md:min-h-[54px]'} py-[9px] ${i === active ? 'bg-[#EFF9CB] dark:bg-white/15 -mx-2 px-2 !w-[calc(100%+1rem)] rounded-xl' : ''}`}
            >
              {row.photo !== undefined && (
                <span aria-hidden="true" className="shrink-0 w-[46px] h-[46px] max-md:h-[44px] max-md:w-[44px] rounded-xl border border-black/15 dark:border-white/15 bg-neutral-100 dark:bg-neutral-800 bg-cover bg-center" style={row.photo ? { backgroundImage: `url("${row.photo}")` } : undefined} />
              )}
              <span className="flex-1 min-w-0 flex flex-col gap-px">
                <span className="row-title">{row.title}</span>
                {row.sub && <span className="row-sub tabular-nums">{row.sub}</span>}
              </span>
              {(row.value || row.action) && (
                <span className="shrink-0 max-w-[46%] flex flex-col items-end text-right">
                  {row.value && <span className="row-value">{row.value}</span>}
                  {row.action && <span className="text-[15px] max-md:text-[13px] muted font-semibold">{row.action}</span>}
                  {row.valueHint && <span className="text-[15px] max-md:text-[13px] status-bad">{row.valueHint}</span>}
                </span>
              )}
              {withAdd && (
                <span className={`shrink-0 grid place-items-center w-[76px] h-11 rounded-xl font-semibold ${row.added
                  ? 'bg-neutral-950 text-white dark:bg-neutral-50 dark:text-neutral-950'
                  : i === active
                    ? 'bg-white text-neutral-950 dark:bg-neutral-800 dark:text-neutral-50'
                    : 'bg-[#EFF9CB] text-neutral-950 dark:bg-white/15 dark:text-neutral-50'}`}
                >
                  {row.added ? 'Added' : 'Add'}
                </span>
              )}
            </button>
          )
        })}
        {shown.length === 0 && <p className="py-4 text-neutral-600 dark:text-neutral-400">{emptyText}</p>}
        {matches.length > shown.length && (
          <button type="button" onClick={() => setLimit(n => n + PAGE)} className="min-h-[56px] max-md:min-h-[52px] shrink-0 font-semibold text-left">
            Show more ({matches.length - shown.length} left)
          </button>
        )}
      </div>
    </div>
  )
}
