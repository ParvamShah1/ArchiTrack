import { useCallback } from 'react'

/**
 * Returns an onKeyDown handler that moves focus to the next input/select/textarea
 * within the same form when Enter is pressed (instead of submitting).
 * Skips disabled and hidden fields. On the last field, does nothing (allows form submit).
 */
export function useEnterNavigation() {
  return useCallback((e) => {
    if (e.key !== 'Enter') return
    if (e.target.tagName === 'BUTTON') return // allow Enter on buttons
    if (e.target.tagName === 'TEXTAREA') {
      // Shift+Enter always inserts a newline. Plain Enter inserts a newline too,
      // EXCEPT for textareas that opt into navigation (data-enter-nav) — e.g. the
      // item description fields, which should jump to the next field on Enter and
      // only add a line on Shift+Enter. Other textareas (Notes) keep Enter = newline.
      if (e.shiftKey || !e.target.hasAttribute('data-enter-nav')) return
    }

    const form = e.target.closest('form')
    if (!form) return

    const focusable = Array.from(
      form.querySelectorAll('input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])')
    ).filter(el => el.offsetParent !== null) // visible only

    const currentIndex = focusable.indexOf(e.target)
    if (currentIndex === -1) return

    const nextField = focusable[currentIndex + 1]
    if (nextField) {
      e.preventDefault()
      nextField.focus()
      if (nextField.tagName === 'INPUT' && nextField.type !== 'number') {
        nextField.select()
      }
    }
  }, [])
}
