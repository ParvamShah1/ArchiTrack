'use client'

import { useState, useEffect, useRef } from 'react'
import { ChevronDown, X } from 'lucide-react'

export default function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = 'Select...',
  disabled = false,
  required = false,
  clearable = false,
  className = '',
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlightIndex, setHighlightIndex] = useState(0)
  const containerRef = useRef(null)
  const inputRef = useRef(null)
  const listRef = useRef(null)

  const selected = options.find(o => o.value === value) || null

  const filtered = query.trim()
    ? options.filter(o => o.label.toLowerCase().includes(query.toLowerCase()))
    : options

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
    const el = listRef.current.querySelector(`[data-index="${highlightIndex}"]`)
    if (el) el.scrollIntoView({ block: 'nearest' })
  }, [highlightIndex, open])

  function openDropdown() {
    setOpen(true)
    setHighlightIndex(0)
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

  return (
    <div ref={containerRef} className={`relative ${className}`}>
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
        <ul
          ref={listRef}
          className="absolute z-20 mt-1 w-full max-h-60 overflow-auto bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-lg py-1"
        >
          {filtered.length === 0 ? (
            <li className="px-4 py-2 text-sm text-neutral-500 dark:text-neutral-400">No matches</li>
          ) : (
            filtered.map((opt, idx) => (
              <li
                key={opt.value}
                data-index={idx}
                onMouseDown={(e) => { e.preventDefault(); pick(opt) }}
                onMouseEnter={() => setHighlightIndex(idx)}
                className={`px-4 py-2 text-sm cursor-pointer ${idx === highlightIndex ? 'bg-neutral-100 dark:bg-white/10' : ''} ${opt.value === value ? 'font-semibold text-brand' : 'text-neutral-800 dark:text-neutral-200'}`}
              >
                {opt.label}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}
