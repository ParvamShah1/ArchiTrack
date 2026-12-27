'use client'

import { ChevronLeft } from 'lucide-react'

export function DialogHeader({ title, onBack, disabled }) {
  return (
    <div className="page-top flex items-center gap-2 min-h-[48px] max-md:min-h-[44px] md:min-h-0">
      <button type="button" onClick={onBack} disabled={disabled} aria-label="Back" className="btn-icon-plain -ml-3 md:hidden">
        <ChevronLeft size={26} />
      </button>
      <h2 className="flex-1 min-w-0 text-2xl max-md:text-[20px] font-semibold leading-tight tracking-tight">{title}</h2>
    </div>
  )
}

/** Card with a label and an on/off switch; the whole card is the button. */
export function ToggleCard({ title, hint, checked, onChange, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      disabled={disabled}
      className="card w-full min-h-[60px] max-md:min-h-[54px] px-4 py-2 flex items-center justify-between gap-3.5 text-left disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span className="min-w-0 flex flex-col">
        <span className="row-title">{title}</span>
        {hint && <span className="row-sub">{hint}</span>}
      </span>
      <span className={`shrink-0 w-[54px] h-8 p-1 rounded-full transition-colors ${checked ? 'bg-neutral-950 dark:bg-brand' : 'bg-[#8B8B92] dark:bg-neutral-700'}`}>
        <span className={`block w-6 h-6 rounded-full transition-transform ${checked ? 'translate-x-[22px] bg-brand dark:bg-neutral-950' : 'bg-white'}`} />
      </span>
    </button>
  )
}
