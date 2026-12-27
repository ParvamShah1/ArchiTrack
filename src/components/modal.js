'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

const DEFAULT_PANEL =
  'bg-white dark:bg-neutral-900 text-neutral-950 dark:text-neutral-50 border border-neutral-200 dark:border-neutral-800 rounded-[20px] max-md:rounded-[16px] p-5 md:p-6 w-full max-w-md max-h-[90dvh] overflow-y-auto'

/**
 * Portal-based modal shell.
 *
 * Renders the overlay + panel into document.body via createPortal so the
 * `position: fixed` overlay always pins to the viewport. Rendering inline
 * breaks in Safari/WebKit whenever an ancestor establishes a containing
 * block for fixed elements (e.g. the dashboard header's `backdrop-blur`),
 * causing the modal to drop into normal page flow instead of floating.
 *
 * Owns Escape-to-close and body scroll lock while mounted. Callers gate
 * rendering (`{open && <Modal .../>}`), so the effects activate only while
 * the modal is visible.
 */
export default function Modal({
  onClose,
  children,
  panelClassName = DEFAULT_PANEL,
  closeOnBackdrop = true,
}) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  if (!mounted) return null

  return createPortal(
    <div
      className="fixed inset-0 bg-black/50 max-md:text-[14px] max-md:leading-[1.35] flex items-center justify-center z-50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      onClick={closeOnBackdrop ? onClose : undefined}
    >
      <div className={panelClassName} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>,
    document.body
  )
}
