'use client'

import { ChevronLeft, X } from 'lucide-react'
import Modal from '@/components/modal'

/**
 * A dialog that is a whole screen on a phone (back arrow, title, the main
 * button pinned at the bottom) and a normal popup on a computer.
 * `footer` is the bottom bar. With `keepOpen`, Escape and a click outside do
 * not close it, so a half-filled form is not lost.
 */
export default function PhoneScreen({ title, sub, actions, footer, onClose, disabled = false, keepOpen = false, wide = false, children }) {
  return (
    <Modal
      onClose={keepOpen || disabled ? undefined : onClose}
      panelClassName={`fixed inset-0 flex flex-col bg-neutral-50 dark:bg-[#131315] text-neutral-950 dark:text-neutral-50 md:static md:w-full ${wide ? 'md:max-w-4xl' : 'md:max-w-xl'} md:max-h-[90dvh] md:rounded-[20px] md:border md:border-neutral-200 md:bg-white md:dark:border-neutral-800 md:dark:bg-neutral-900 overflow-hidden`}
    >
      <div className="flex-1 min-h-0 overflow-y-auto px-[max(1.25rem,calc(50%-260px))] max-md:px-[max(1rem,calc(50%-264px))] md:px-6 pt-[max(1.5rem,env(safe-area-inset-top))] max-md:pt-[calc(8px+env(safe-area-inset-top))] pb-6 flex flex-col gap-4 [&>*]:shrink-0">
        <div className="page-top flex items-center gap-2 min-h-[48px] max-md:min-h-[44px]">
          <button type="button" onClick={onClose} disabled={disabled} aria-label="Back" className="btn-icon-plain -ml-3 md:hidden">
            <ChevronLeft size={26} />
          </button>
          <div className="flex-1 min-w-0">
            <h2 className="text-2xl max-md:text-[20px] font-semibold leading-tight tracking-tight break-words">{title}</h2>
            {sub && <p className="page-sub break-words">{sub}</p>}
          </div>
          {actions}
          <button type="button" onClick={onClose} disabled={disabled} aria-label="Close" className="btn-icon-plain -mr-2 hidden md:inline-grid">
            <X size={22} />
          </button>
        </div>
        {children}
      </div>
      {footer && (
        <div className="shrink-0 flex flex-col gap-2.5 px-[max(1.25rem,calc(50%-260px))] max-md:px-[max(1rem,calc(50%-264px))] md:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white dark:bg-neutral-900 border-t border-neutral-200 dark:border-neutral-800">
          {footer}
        </div>
      )}
    </Modal>
  )
}
