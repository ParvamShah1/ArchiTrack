import { ChevronLeft, Minus, Plus, X } from 'lucide-react'
import Modal from '@/components/modal'

// Shared look for the Buy screens (orders, bills, creditors, suppliers).

/** Second-strongest button: a light wash of the shop's colour. */
export const BTN_SOFT = 'btn h-[50px] text-[17px] bg-[color-mix(in_srgb,var(--color-brand)_45%,white)] text-neutral-950 hover:bg-[color-mix(in_srgb,var(--color-brand)_60%,white)] dark:bg-[color-mix(in_srgb,var(--color-brand)_22%,#131315)] dark:text-neutral-50 dark:hover:bg-[color-mix(in_srgb,var(--color-brand)_32%,#131315)] disabled:opacity-50'
/** Delete, discard, cancel at the end of a screen. */
export const BTN_DANGER_SOFT = 'btn h-[50px] text-[17px] bg-[#FBEAE7] text-[#B42318] hover:bg-[#F7DAD5] dark:bg-red-500/15 dark:text-red-400 dark:hover:bg-red-500/25 disabled:opacity-50'
/** Buttons two to a row on a phone (an odd last one takes the row), in a line on a computer. */
export const BTN_GRID = 'grid grid-cols-2 gap-2.5 [&>:last-child:nth-child(odd)]:col-span-2 md:flex md:flex-wrap'
/** One cell of a two-across button grid. */
export const BTN_CELL = 'btn btn-secondary h-auto min-h-[50px] !px-2.5 md:!px-[22px] !whitespace-normal text-center leading-tight'
export const BTN_CELL_DANGER = `${BTN_CELL} !text-[#B42318] dark:!text-red-400`
/** Money the shop still owes. */
export const DUE = 'text-[#B42318] dark:text-red-400'
/** The open row of a list that has a panel beside it (computer). */
export const ROW_ON = '[&>td]:!bg-[color-mix(in_srgb,var(--color-brand)_45%,white)] dark:[&>td]:!bg-[color-mix(in_srgb,var(--color-brand)_18%,#131315)]'

export const rupees = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

/** "24 Dec", with the year only when it isn't this year. */
export function shortDate(value) {
  if (!value) return ''
  const zone = { timeZone: 'Asia/Kolkata' }
  const d = new Date(value)
  const year = (x) => x.toLocaleDateString('en-IN', { year: 'numeric', ...zone })
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(year(d) === year(new Date()) ? {} : { year: 'numeric' }), ...zone })
}

/** The screen's one figure: a label and a large amount. */
export function Figure({ label, value, due = false, note }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="muted">{label}</span>
      <span className={`text-[42px] font-semibold leading-none tracking-[-0.03em] tabular-nums break-words ${due ? DUE : ''}`}>{value}</span>
      {note}
    </div>
  )
}

/** Label on the left, figure on the right. */
export function FactRow({ label, value, className = '' }) {
  return (
    <div className="flex items-center justify-between gap-3 min-h-[48px] py-2">
      <span className="muted">{label}</span>
      <span className={`font-semibold tabular-nums text-right break-words min-w-0 ${className}`}>{value}</span>
    </div>
  )
}

/** The on/off mark inside a switch button. */
export function SwitchMark({ on }) {
  return (
    <span className={`block shrink-0 w-[54px] h-8 p-1 rounded-full transition-colors ${on ? 'bg-neutral-950 dark:bg-neutral-50' : 'bg-[#8B8B92] dark:bg-neutral-700'}`}>
      <span className={`block w-6 h-6 rounded-full transition-transform ${on ? 'translate-x-[22px] bg-brand' : 'bg-white'}`} />
    </span>
  )
}

/** Minus, a box you can type in, plus. The input is passed as `children`. */
export function Stepper({ name, onLess, onMore, lessDisabled, moreDisabled, children }) {
  const round = 'grid place-items-center shrink-0 w-11 h-11 rounded-full bg-[#F5F5F5] hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 disabled:opacity-40'
  return (
    <div className="shrink-0 flex items-center">
      <button type="button" onClick={onLess} disabled={lessDisabled} aria-label={`One less ${name}`} className={round}><Minus size={18} /></button>
      {children}
      <button type="button" onClick={onMore} disabled={moreDisabled} aria-label={`One more ${name}`} className={round}><Plus size={18} /></button>
    </div>
  )
}
export const STEPPER_INPUT = 'w-14 h-11 bg-transparent text-center text-xl font-semibold tabular-nums rounded-xl focus:outline-none focus:ring-2 focus:ring-brand disabled:opacity-60 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'

/**
 * A form or a choice opened over the page: the whole screen on a phone
 * (title at the top, main button pinned to the bottom), a dialog on a computer.
 */
export function Sheet({ title, sub, onClose, onSubmit, onKeyDown, onInput, footer, children }) {
  const Body = onSubmit ? 'form' : 'div'
  return (
    <Modal
      onClose={onClose}
      panelClassName="fixed inset-0 flex flex-col bg-neutral-50 dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50 md:static md:w-full md:max-w-md md:max-h-[90dvh] md:rounded-[22px] md:bg-white md:dark:bg-neutral-900"
    >
      <div className="flex items-center gap-2 min-h-[48px] px-5 md:px-6 pt-[max(1.5rem,env(safe-area-inset-top))] md:pt-5 pb-4">
        <button type="button" onClick={onClose} aria-label="Back" className="btn-icon-plain -ml-3 md:hidden">
          <ChevronLeft size={26} />
        </button>
        <div className="flex-1 min-w-0">
          <h2 className="text-2xl md:text-xl font-semibold leading-tight tracking-tight break-words">{title}</h2>
          {sub && <p className="page-sub">{sub}</p>}
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="btn-icon-plain -mr-2 hidden md:inline-grid">
          <X size={22} />
        </button>
      </div>
      <Body
        {...(onSubmit ? { onSubmit, onKeyDown, onInput } : {})}
        className="flex-1 min-h-0 flex flex-col"
      >
        <div className="flex-1 min-h-0 overflow-y-auto px-5 md:px-6 pb-6 pt-0.5 flex flex-col gap-4">{children}</div>
        {footer && (
          <div className="flex flex-col gap-3 px-5 md:px-6 pt-3.5 pb-[max(1.75rem,env(safe-area-inset-bottom))] md:pb-5 bg-white dark:bg-neutral-900 border-t border-neutral-100 dark:border-neutral-800 md:rounded-b-[22px]">
            {footer}
          </div>
        )}
      </Body>
    </Modal>
  )
}

/** "+ Add" on a phone, the full wording on a computer. */
export function AddLabel({ children }) {
  return (
    <>
      <Plus size={20} />
      <span className="md:hidden">Add</span>
      <span className="hidden md:inline">{children}</span>
    </>
  )
}
export const BTN_ADD = 'btn h-[46px] pl-[11px] pr-[15px] gap-[5px] bg-brand text-brand-contrast hover:bg-brand-dark md:h-12 md:px-[22px] md:gap-2 md:bg-white md:text-neutral-950 md:border md:border-neutral-200 md:hover:bg-neutral-50 dark:md:bg-neutral-900 dark:md:text-neutral-50 dark:md:border-neutral-800 dark:md:hover:bg-white/5'
/** Wrap a list screen's header: the back arrow is for phones (a computer has the bar above). */
export const LIST_HEADER = 'md:[&_header>a]:hidden'
