'use client'

import { ChevronLeft, X } from 'lucide-react'
import Modal from '@/components/modal'

const PANEL =
  'fixed inset-0 flex flex-col overflow-hidden bg-neutral-50 dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50 '
  + 'md:static md:w-full md:max-h-[90dvh] md:rounded-[20px] md:border md:border-neutral-200 md:bg-white dark:md:bg-neutral-900 dark:md:border-neutral-800'

/**
 * One task on top of a page: a whole screen on a phone (back arrow, title, the
 * action pinned to the bottom), a centred dialog on a computer.
 * With `onSubmit` the content and the footer sit in one <form>.
 */
export default function SheetModal({ title, sub, onClose, onSubmit, footer, busy = false, width = 'md:max-w-lg', children }) {
  const close = () => { if (!busy) onClose() }
  const Body = onSubmit ? 'form' : 'div'
  return (
    <Modal onClose={close} panelClassName={`${PANEL} ${width}`}>
      <div role="dialog" aria-modal="true" aria-label={title} className="flex flex-col flex-1 min-h-0">
        <header className="page-top shrink-0 flex items-center gap-2 min-h-[88px] max-md:min-h-[56px] px-5 max-md:px-4 md:px-6 pt-[max(1.5rem,env(safe-area-inset-top))] max-md:pt-[calc(8px+env(safe-area-inset-top))] pb-4">
          <button type="button" onClick={close} disabled={busy} aria-label="Back" className="btn-icon-plain -ml-3 md:hidden">
            <ChevronLeft size={26} />
          </button>
          <div className="flex-1 min-w-0">
            <h2 className="text-2xl max-md:text-[20px] md:text-xl font-semibold leading-tight tracking-tight break-words">{title}</h2>
            {sub && <p className="page-sub break-words">{sub}</p>}
          </div>
          <button type="button" onClick={close} disabled={busy} aria-label="Close" className="btn-icon-plain -mr-2 hidden md:inline-grid">
            <X size={22} />
          </button>
        </header>
        <Body onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-4 px-5 max-md:px-4 md:px-6 pb-6">
            {children}
          </div>
          {footer && (
            <div className="shrink-0 flex flex-col md:flex-row md:justify-end gap-2.5 px-5 max-md:px-4 md:px-6 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] md:py-4 bg-white dark:bg-neutral-900 border-t border-neutral-200 dark:border-neutral-800">
              {footer}
            </div>
          )}
        </Body>
      </div>
    </Modal>
  )
}
