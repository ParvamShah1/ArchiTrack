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
          className={`w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-800 text-left border border-neutral-300 dark:border-neutral-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand flex items-center gap-2 ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          <span className={`flex-1 min-w-0 truncate ${selected ? 'text-neutral-900 dark:text-neutral-100' : 'text-neutral-400 dark:text-neutral-500'}`}>
            {triggerLabel}
          </span>
          {clearable && selected && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Clear"
              onClick={(e) => { e.stopPropagation(); pick(null) }}
              className="p-2 -m-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
            >
              <X size={16} />
            </span>
          )}
          <ChevronDown size={18} className={`flex-shrink-0 text-neutral-400 dark:text-neutral-500 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      ) : (
      <div
        className={`w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 border border-neutral-300 dark:border-neutral-700 rounded-xl focus-within:outline-none focus-within:ring-2 focus-within:ring-brand flex items-center gap-2 ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-text'}`}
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
          className="flex-1 min-w-0 bg-transparent text-neutral-900 dark:text-neutral-100 outline-none placeholder-neutral-400 dark:placeholder-neutral-500"
        />
        {clearable && selected && !disabled && (
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); pick(null) }}
            className="p-2 -m-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
            tabIndex={-1}
          >
            <X size={16} />
          </button>
        )}
        <ChevronDown size={18} className={`text-neutral-400 dark:text-neutral-500 transition-transform ${open ? 'rotate-180' : ''}`} />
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
        <div className="absolute z-20 mt-1 w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-lg overflow-hidden">
        {searchInPanel && (
          <div className="p-2 border-b border-neutral-200 dark:border-neutral-700">
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 dark:text-neutral-500 pointer-events-none" />
              <input
                ref={panelSearchRef}
                type="text"
                value={query}
                onChange={(e) => { setQuery(e.target.value); setHighlightIndex(0) }}
                onKeyDown={handleKeyDown}
                placeholder="Type to search..."
                aria-label="Search options"
                className="w-full pl-9 pr-8 py-2.5 text-base bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-brand"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => { setQuery(''); panelSearchRef.current?.focus() }}
                  aria-label="Clear search"
                  className="absolute right-1 top-1/2 -translate-y-1/2 p-2 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            {query.trim() && (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1.5 px-1">
                {filtered.length} of {options.length} match
              </p>
            )}
          </div>
        )}
        <ul
          ref={listRef}
          className="relative max-h-60 overflow-auto py-1"
        >
          {filtered.length === 0 ? (
            <li className="px-4 py-2 text-sm text-neutral-500 dark:text-neutral-400">No matches</li>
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
                className={`px-4 py-2 text-sm cursor-pointer ${idx === highlightIndex ? 'bg-neutral-100 dark:bg-white/10' : ''} ${opt.value === value ? 'font-semibold text-brand' : 'text-neutral-800 dark:text-neutral-200'}`}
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
