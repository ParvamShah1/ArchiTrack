'use client'

import { useState, useEffect, useRef } from 'react'
import { ChevronDown, X, Search } from 'lucide-react'

export default function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = 'Select...',
  disabled = false,
  required = false,
  clearable = false,
  className = '',
  // Opt-in: render a button trigger with the search box INSIDE the panel.
  // Avoids the mobile keyboard popping open just to browse a long list.
  searchInPanel = false,
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlightIndex, setHighlightIndex] = useState(0)
  const containerRef = useRef(null)
  const inputRef = useRef(null)
  const panelSearchRef = useRef(null)
  const listRef = useRef(null)
  // Where the mouse last was over the list. Arrow keys scroll the list, which
  // slides a new option under a mouse that is not moving; the browser reports
  // that as the mouse entering it. Only a real move should take the highlight
  // away from the keyboard, or it keeps jumping back to the option under the
  // mouse and the down arrow seems stuck.
  const pointerRef = useRef(null)

  const selected = options.find(o => o.value === value) || null

  // Word-order-independent search: every typed word must appear somewhere in
  // the label ("gurjan posh" finds "POSH GURJAN 2DC PLY"). Falls back to a
  // spacing-insensitive match so "2dcply" still finds "2DC PLY".
  //
  // Options may carry `searchText` (matched instead of the label) and
  // `searchOnly` (hidden until something is typed) — e.g. an item's other
  // names, which should find it without doubling the browse list.
  const q = query.trim().toLowerCase()
  const filtered = q
    ? options.filter(o => {
        const label = (o.searchText ?? o.label).toLowerCase()
        if (q.split(/\s+/).every(word => label.includes(word))) return true
        return label.replace(/\s+/g, '').includes(q.replace(/\s+/g, ''))
      })
    : options.filter(o => !o.searchOnly)

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    if (!open || !listRef.current) return
    const list = listRef.current
    const el = list.querySelector(`[data-index="${highlightIndex}"]`)
    if (!el) return
    // Scroll only the list itself. scrollIntoView also scrolls any ancestor
    // (even an overflow-hidden card), which shifted the page under the dropdown.
    if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop
    else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight
    }
  }, [highlightIndex, open])

  function openDropdown() {
    setOpen(true)
    setHighlightIndex(0)

    // Desktop: focus the search so you can type immediately.
    // Touch devices: do NOT focus — that would raise the keyboard when the
    // user only wants to browse. They tap the search box when they want it.
    if (searchInPanel) {
      const finePointer = typeof window !== 'undefined'
        && window.matchMedia?.('(pointer: fine)').matches
      if (finePointer) {
        requestAnimationFrame(() => panelSearchRef.current?.focus())
      }
    }
  }

  function pick(opt) {
    if (opt) {
      onChange(opt.value, opt)
    } else {
      onChange('', null)
    }
    setOpen(false)
    setQuery('')
    inputRef.current?.blur()
  }

  function handleKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      e.stopPropagation()
      if (!open) {
        openDropdown()
        return
      }
      setHighlightIndex(i => Math.min(i + 1, filtered.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      e.stopPropagation()
      setHighlightIndex(i => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      if (open && filtered[highlightIndex]) {
        e.preventDefault()
        e.stopPropagation()
        pick(filtered[highlightIndex])
      }
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
        setQuery('')
      }
    }
  }

  const triggerLabel = selected?.label || placeholder

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {searchInPanel ? (
        <button
          type="button"
          disabled={disabled}
          onClick={() => { if (!disabled) (open ? setOpen(false) : openDropdown()) }}
          onKeyDown={handleKeyDown}
          className={`w-full min-h-[54px] max-md:min-h-[46px] px-4 max-md:px-3.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-[14px] max-md:rounded-[12px] text-[18px] max-md:text-[15px] font-semibold text-left focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent flex items-center gap-2 ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          <span className={`flex-1 min-w-0 truncate ${selected ? 'text-neutral-950 dark:text-neutral-50' : 'font-normal text-neutral-400 dark:text-neutral-500'}`}>
            {triggerLabel}
          </span>
          {clearable && selected && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Clear"
              onClick={(e) => { e.stopPropagation(); pick(null) }}
              className="grid place-items-center w-11 h-11 -my-2 -mx-2 shrink-0 rounded-xl text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-50"
            >
              <X size={18} />
            </span>
          )}
          <ChevronDown size={20} className={`shrink-0 text-neutral-600 dark:text-neutral-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      ) : (
      <div
        className={`w-full min-h-[54px] max-md:min-h-[46px] px-4 max-md:px-3.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-[14px] max-md:rounded-[12px] text-[18px] max-md:text-[15px] font-semibold text-neutral-950 dark:text-neutral-50 focus-within:outline-none focus-within:ring-2 focus-within:ring-brand focus-within:border-transparent flex items-center gap-2 ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-text'}`}
        onClick={() => {
          if (disabled) return
          openDropdown()
          inputRef.current?.focus()
        }}
      >
        <input
          ref={inputRef}
          type="text"
          value={open ? query : (selected?.label || '')}
          onChange={(e) => {
            setQuery(e.target.value)
            setHighlightIndex(0)
            if (!open) setOpen(true)
          }}
          onFocus={() => { if (!disabled) openDropdown() }}
          onKeyDown={handleKeyDown}
          placeholder={selected ? selected.label : placeholder}
          disabled={disabled}
          className="flex-1 min-w-0 h-11 bg-transparent font-semibold text-neutral-950 dark:text-neutral-50 outline-none placeholder:font-normal placeholder:text-neutral-400 dark:placeholder:text-neutral-500"
        />
        {clearable && selected && !disabled && (
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); pick(null) }}
            className="grid place-items-center w-11 h-11 -my-2 -mx-2 shrink-0 rounded-xl text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-50"
            tabIndex={-1}
          >
            <X size={18} />
          </button>
        )}
        <ChevronDown size={20} className={`shrink-0 text-neutral-600 dark:text-neutral-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </div>
      )}

      {required && (
        <input
          type="text"
          tabIndex={-1}
          required
          value={value || ''}
          onChange={() => {}}
          aria-hidden="true"
          className="absolute left-0 bottom-0 w-full h-0 opacity-0 pointer-events-none"
        />
      )}

      {open && !disabled && (
        <div className="absolute z-20 mt-1.5 w-full bg-white dark:bg-neutral-900 text-neutral-950 dark:text-neutral-50 border border-neutral-200 dark:border-neutral-800 rounded-2xl max-md:rounded-[16px] shadow-lg overflow-hidden">
        {searchInPanel && (
          <div className="p-2.5 border-b border-neutral-100 dark:border-neutral-800">
            <div className="relative">
              <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-600 dark:text-neutral-400 pointer-events-none" />
              <input
                ref={panelSearchRef}
                type="text"
                value={query}
                onChange={(e) => { setQuery(e.target.value); setHighlightIndex(0) }}
                onKeyDown={handleKeyDown}
                placeholder="Type to search..."
                aria-label="Search options"
                className="w-full h-11 pl-11 pr-11 text-base max-md:text-[14px] max-md:leading-[1.35] bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-neutral-950 dark:text-neutral-50 placeholder:text-neutral-600 dark:placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-brand"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => { setQuery(''); panelSearchRef.current?.focus() }}
                  aria-label="Clear search"
                  className="absolute right-0 top-1/2 -translate-y-1/2 grid place-items-center w-11 h-11 rounded-xl text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-50"
                >
                  <X size={16} />
                </button>
              )}
            </div>
            {query.trim() && (
              <p className="text-sm max-md:text-[13px] max-md:leading-[1.35] text-neutral-600 dark:text-neutral-400 mt-1.5 px-1 tabular-nums">
                {filtered.length} of {options.length} match
              </p>
            )}
          </div>
        )}
        <ul
          ref={listRef}
          className="relative max-h-64 overflow-auto px-1.5 py-1.5"
        >
          {filtered.length === 0 ? (
            <li className="flex items-center min-h-[44px] px-3 text-base max-md:text-[14px] max-md:leading-[1.35] text-neutral-600 dark:text-neutral-400">No matches</li>
          ) : (
            filtered.map((opt, idx) => (
              <li
                key={opt.value}
                data-index={idx}
                onMouseDown={(e) => { e.preventDefault(); pick(opt) }}
                onMouseMove={(e) => {
                  const last = pointerRef.current
                  pointerRef.current = { x: e.clientX, y: e.clientY }
                  if (last && last.x === e.clientX && last.y === e.clientY) return
                  if (idx !== highlightIndex) setHighlightIndex(idx)
                }}
                className={`flex items-center min-h-[44px] px-3 py-2 rounded-xl text-base max-md:text-[14px] leading-snug cursor-pointer ${idx === highlightIndex ? 'bg-[#EFF9CB] text-neutral-950 dark:bg-white/15 dark:text-neutral-50' : ''} ${opt.value === value ? 'font-semibold' : 'font-normal'}`}
              >
                {opt.label}
              </li>
            ))
          )}
        </ul>
        </div>
      )}
    </div>
  )
}
