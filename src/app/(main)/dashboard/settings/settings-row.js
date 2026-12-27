'use client'

import { useSettingsView } from './settings-view'

/**
 * One block of a settings screen: an optional muted heading, a line under
 * it, then the block's cards. Steps aside while a second screen (a form or
 * one record) is open.
 */
export default function SettingsRow({ title, hint, children }) {
  const { view } = useSettingsView()
  if (view) return null
  return (
    <section className="flex flex-col gap-2.5">
      {title && <h3 className="section-title">{title}</h3>}
      {hint && <p className="muted -mt-1">{hint}</p>}
      <div className="min-w-0 flex flex-col gap-4">{children}</div>
    </section>
  )
}
