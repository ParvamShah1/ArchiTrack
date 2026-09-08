'use client'

/**
 * One settings row: label + hint on the left, the control on the right.
 * Rows stack with dividers inside a settings section (see settings-shell).
 * `action` (optional) is a small button shown under the hint, e.g. "Add".
 */
export default function SettingsRow({ title, hint, action = null, children }) {
  return (
    <div className="md:grid md:grid-cols-[minmax(0,260px)_minmax(0,1fr)] md:gap-x-8 lg:gap-x-12">
      <div className="mb-4 md:mb-0">
        <div className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">{title}</div>
        {hint && <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">{hint}</p>}
        {action && <div className="mt-3 [&>button]:w-full [&>button]:justify-center md:[&>button]:w-auto">{action}</div>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  )
}
