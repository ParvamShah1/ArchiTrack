'use client'

import { useEffect } from 'react'

/**
 * Alt+S submits the form in `formRef` — same as clicking its submit button,
 * so the browser's required-field checks and the form's onSubmit still run.
 * Does nothing while the submit button is disabled (saving, or nothing to save).
 * Matches the physical S key (e.code), since Option+S on a Mac types "ß".
 */
export function useSaveShortcut(formRef) {
  useEffect(() => {
    function onKeyDown(e) {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.code !== 'KeyS') return
      const form = formRef.current
      if (!form) return
      e.preventDefault()
      const button = form.querySelector('button[type="submit"]')
      if (button?.disabled) return
      form.requestSubmit()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [formRef])
}
