'use client'

// A search box with its results always in view: the phone's customer list, and
// "Pick from stock" on both. Takes the same options, and searches them the same
// way, as SearchableSelect (every typed word, in any order; `searchOnly` options
// stay hidden until something is typed).
//
// Keyboard: type, then up/down and Enter. Enter does nothing special until the
// user has typed or used the arrows, so tabbing through the form never picks.

import { useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'

const PAGE = 60

export default function PickList({
  options,
  onPick,
  placeholder,
  // (option) → { title, sub, value, valueHint, added }
  describe,
  // Show an Add / Added pill at the end of each row
  withAdd = false,
  // Extra first row (hidden while searching)
  lead = null,
  emptyText = 'No matches',
  // The list scrolls inside its own box (computer) instead of with the page
  scroll = false,
  // Rows sit straight on the surrounding card instead of in a card of their own
  plain = false,
}) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(-1)
  const [limit, setLimit] = useState(PAGE)
  const inputRef = useRef(null)
  const listRef = useRef(null)

  const q = query.trim().toLowerCase()
  const matches = q
    ? options.filter(o => {
        const label = (o.searchText ?? o.label).toLowerCase()
        if (q.split(/\s+/).every(word => label.includes(word))) return true
        return label.replace(/\s+/g, '').includes(q.replace(/\s+/g, ''))
      })
    : options.filter(o => !o.searchOnly)
  const shown = matches.slice(0, limit)

  // Keep the row picked with the arrow keys in view
  useEffect(() => {
    const row = active >= 0 && listRef.current?.querySelector(`[data-index="${active}"]`)
    if (!row) return
    if (!scroll) { row.scrollIntoView({ block: 'nearest' }); return }
    const list = listRef.current
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop
    else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight
    }
  }, [active, scroll])

  function search(text) {
    setQuery(text)
    setLimit(PAGE)
    setActive(text.trim() ? 0 : -1)
    if (listRef.current) listRef.current.scrollTop = 0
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
    <div className={`flex flex-col ${scroll ? 'min-h-0 flex-1' : 'gap-4'}`}>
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
      <div
        ref={listRef}
        className={`${plain ? 'flex flex-col divide-y divide-neutral-100 dark:divide-neutral-800' : 'list-card'} ${scroll ? 'relative min-h-0 flex-1 overflow-y-auto -mx-2 px-2' : ''}`}
      >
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
              className={`flex items-center gap-3 w-full shrink-0 text-left ${withAdd && !plain ? 'min-h-[72px]' : 'min-h-[64px]'} py-[9px] ${i === active ? 'bg-[#EFF9CB] dark:bg-white/15 -mx-2 px-2 !w-[calc(100%+1rem)] rounded-xl' : ''}`}
            >
              <span className="flex-1 min-w-0 flex flex-col gap-px">
                <span className={plain ? 'font-semibold leading-tight break-words' : 'row-title'}>{row.title}</span>
                {row.sub && <span className="row-sub tabular-nums">{row.sub}</span>}
              </span>
              {row.value && (
                <span className="shrink-0 max-w-[46%] flex flex-col items-end text-right">
                  <span className="row-value">{row.value}</span>
                  {row.valueHint && <span className="text-[15px] status-bad">{row.valueHint}</span>}
                </span>
              )}
              {withAdd && (
                <span className={`shrink-0 grid place-items-center w-[76px] h-11 rounded-full font-semibold ${row.added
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
          <button type="button" onClick={() => setLimit(n => n + PAGE)} className="min-h-[56px] shrink-0 font-semibold text-left">
            Show more ({matches.length - shown.length} left)
          </button>
        )}
      </div>
    </div>
  )
}
