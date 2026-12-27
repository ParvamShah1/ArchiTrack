'use client'

const TRACK = 'shrink-0 w-[54px] h-8 p-1 rounded-full transition-colors'
const KNOB = 'block w-6 h-6 rounded-full transition-transform'
const CARD = 'card flex items-center justify-between gap-3.5 w-full min-h-[60px] max-md:min-h-[54px] px-4 py-2 text-left'

function Words({ title, hint, more }) {
  return (
    <span className="min-w-0 flex flex-col">
      <span className="row-title">{title}</span>
      {hint && <span className="row-sub leading-[1.35]">{hint}</span>}
      {more && <span className="row-sub leading-[1.35] hidden md:block">{more}</span>}
    </span>
  )
}

/**
 * A card that is one on/off switch: what it does, a line under it, the
 * switch at the end. `more` is a longer explanation shown on a computer.
 */
export function SwitchRow({ title, hint, more, checked, onChange, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      disabled={disabled}
      className={`${CARD} disabled:opacity-60 disabled:cursor-not-allowed`}
    >
      <Words title={title} hint={hint} more={more} />
      <span aria-hidden="true" className={`${TRACK} ${checked ? 'bg-neutral-950 dark:bg-brand' : 'bg-[#8B8B92]'}`}>
        <span className={`${KNOB} ${checked ? 'translate-x-[22px] bg-brand dark:bg-brand-contrast' : 'bg-white'}`} />
      </span>
    </button>
  )
}

/** The same card for a plain form: a checkbox that is sent with the form. */
export function SwitchField({ name, title, hint, defaultChecked }) {
  return (
    <label className={`${CARD} cursor-pointer focus-within:ring-2 focus-within:ring-brand`}>
      <Words title={title} hint={hint} />
      <input type="checkbox" name={name} value="true" defaultChecked={defaultChecked} className="peer sr-only" />
      <span aria-hidden="true" className={`${TRACK} bg-[#8B8B92] peer-checked:bg-neutral-950 dark:peer-checked:bg-brand [&>span]:bg-white peer-checked:[&>span]:translate-x-[22px] peer-checked:[&>span]:bg-brand dark:peer-checked:[&>span]:bg-brand-contrast`}>
        <span className={KNOB} />
      </span>
    </label>
  )
}
