'use client'

import { Trash2 } from 'lucide-react'
import Modal from '@/components/modal'

/** "Delete …?" with Keep it / Delete. An error from the delete shows in the dialog. */
export default function AskDialog({ title, text, confirmLabel, busy = false, error = '', onKeep, onConfirm }) {
  return (
    <Modal
      onClose={busy ? undefined : onKeep}
      panelClassName="w-full max-w-[430px] max-h-[90dvh] overflow-y-auto flex flex-col gap-3 p-6 rounded-[18px] bg-white text-neutral-950 border border-neutral-200 dark:bg-neutral-900 dark:text-neutral-50 dark:border-neutral-800"
    >
      <div role="alertdialog" aria-modal="true" aria-label={title} className="flex flex-col gap-3">
        <h2 className="text-xl max-md:text-[18px] font-semibold leading-tight break-words">{title}</h2>
        <p className="muted">{text}</p>
        {error && <p role="alert" className="status-bad">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2.5 pt-2">
          <button type="button" autoFocus onClick={onKeep} disabled={busy} className="btn btn-soft h-[46px] max-md:h-[44px] px-5">Keep it</button>
          <button type="button" onClick={onConfirm} disabled={busy} className="btn h-[46px] max-md:h-[44px] px-5 bg-[#B42318] text-white hover:bg-[#93190F] disabled:opacity-50">
            <Trash2 size={18} />
            {busy ? 'Deleting' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  )
}
