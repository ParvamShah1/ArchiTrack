'use client'

/** On/off switch (a real role="switch" button). Give it `label` when no visible label names it. */
export function Switch({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      disabled={disabled}
      className={`relative inline-flex h-8 w-[52px] shrink-0 items-center rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed after:absolute after:-inset-2 after:content-[''] ${
        checked ? 'bg-neutral-950 dark:bg-neutral-50' : 'bg-neutral-300 dark:bg-neutral-700'
      }`}
    >
      <span
        className={`inline-block h-6 w-6 transform rounded-full transition-transform ${
          checked ? 'translate-x-6 bg-white dark:bg-neutral-950' : 'translate-x-1 bg-white'
        }`}
      />
    </button>
  )
}

/** A row in a list-card: what the switch does, a line under it, the switch at the end. */
export function SwitchRow({ title, hint, checked, onChange, disabled }) {
  return (
    <div className="row">
      <div className="flex-1 min-w-0 flex flex-col gap-px">
        <span className="row-title">{title}</span>
        {hint && <span className="row-sub">{hint}</span>}
      </div>
      <Switch checked={checked} onChange={onChange} disabled={disabled} label={title} />
    </div>
  )
}
