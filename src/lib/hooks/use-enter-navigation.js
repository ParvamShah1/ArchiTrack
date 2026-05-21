import { useCallback } from 'react'

/**
 * Returns an onKeyDown handler that moves focus to the next input/select/textarea
 * within the same form when Enter is pressed (instead of submitting).
 * Skips disabled and hidden fields. On the last field, does nothing (allows form submit).
 */
export function useEnterNavigation() {
  return useCallback((e) => {
    if (e.key !== 'Enter') return
    if (e.target.tagName === 'TEXTAREA') return // allow Enter in textareas
    if (e.target.tagName === 'BUTTON') return // allow Enter on buttons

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
