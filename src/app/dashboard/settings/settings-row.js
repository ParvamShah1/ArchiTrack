'use client'

/**
 * One settings block: heading and hint, an optional button beside the
 * heading (e.g. "Add"), then the block's cards and fields.
 * Blocks stack inside a settings section (see settings-shell).
 */
export default function SettingsRow({ title, hint, action = null, children }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2.5">
        <div className="min-w-0 flex-1 basis-60">
          <h2 className="text-[19px] font-semibold leading-tight">{title}</h2>
          {hint && <p className="page-sub mt-1">{hint}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}
