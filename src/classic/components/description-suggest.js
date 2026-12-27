'use client'

import { useLayoutEffect, useRef, useState } from 'react'

/**
 * Free-text description textarea with a history dropdown: past custom-item
 * descriptions filter as you type; picking one fills the text AND lets the
 * caller recall its last rate (via onPick). Typing something new works
 * exactly like a plain textarea.
 *
 * Suggestions may carry a `hint` (shown on the right, e.g. "Real name").
 * `showAllOnFocus`: list every suggestion on focus (not just ones matching the
 * text already in the box) until the user types — used for picking an item's
 * name, where the box is usually pre-filled.
 * `caption`: small grey line under the box (e.g. the real stock item).
 */
export default function DescriptionSuggest({
  value,
  onChange,
  onPick,
  suggestions = [],
  inputRef,
  onInput,
  placeholder = 'Enter description',
  className = '',
  showAllOnFocus = false,
  caption = null,
  required = true,
}) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState(false)
  const nodeRef = useRef(null)

  // Size to prefilled text (e.g. an inventory line's description), not only on typing
  useLayoutEffect(() => {
    if (onInput && nodeRef.current) onInput(nodeRef.current)
  }, [value, onInput])

  const q = String(value || '').trim().toLowerCase()
  const filtered = suggestions
    .filter(s => (showAllOnFocus && !typed) || !q || s.description.toLowerCase().includes(q))
    .slice(0, showAllOnFocus ? 30 : 8)

  return (
    <div className="relative">
      <textarea
        ref={(el) => {
          nodeRef.current = el
          inputRef?.(el)
        }}
        rows={1}
        data-enter-nav
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setTyped(true) }}
        onInput={onInput}
        onFocus={() => { setOpen(true); setTyped(false) }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        className={className}
        required={required}
      />
      {open && filtered.length > 0 && (
        <div className="absolute z-30 left-0 right-0 mt-1 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-lg max-h-56 overflow-y-auto">
          {filtered.map((s, i) => (
            <button
              type="button"
              key={i}
              // onMouseDown + preventDefault so the pick lands before the textarea blurs
              onMouseDown={(e) => { e.preventDefault(); onPick(s); setOpen(false) }}
              className="w-full px-3 py-2.5 text-left text-sm hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
            >
              <span className="flex items-center justify-between gap-3">
                <span className="truncate text-neutral-900 dark:text-neutral-100">{s.description}</span>
                {s.hint && <span className="flex-shrink-0 text-xs text-neutral-500 dark:text-neutral-400">{s.hint}</span>}
              </span>
            </button>
          ))}
        </div>
      )}
      {caption && <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 truncate">{caption}</div>}
    </div>
  )
}
