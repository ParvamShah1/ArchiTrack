'use client'

import { ChevronLeft, X } from 'lucide-react'
import Modal from '@/components/modal'
import { fullPanel } from '@/app/(main)/dashboard/challans/styles'

/** Dialog that is a full screen with a back arrow on a phone, a popup on a computer. */
export default function ScreenDialog({ title, sub, onClose, disabled = false, children }) {
  return (
    <Modal onClose={disabled ? undefined : onClose} panelClassName={fullPanel}>
      <header className="page-top flex items-center gap-2 min-h-[48px] max-md:min-h-[44px] mb-4 max-md:mb-[11px]">
        <button type="button" onClick={onClose} disabled={disabled} aria-label="Back" className="btn-icon-plain -ml-3 md:hidden">
          <ChevronLeft size={26} />
        </button>
        <div className="flex-1 min-w-0">
          <h2 className="text-2xl max-md:text-[20px] font-semibold leading-tight tracking-tight">{title}</h2>
          {sub && <p className="page-sub break-words">{sub}</p>}
        </div>
        <button type="button" onClick={onClose} disabled={disabled} aria-label="Close" className="btn-icon-plain -mr-2 hidden md:inline-grid">
          <X size={24} />
        </button>
      </header>
      {children}
    </Modal>
  )
}
