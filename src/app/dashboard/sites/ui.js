// Small pieces shared by the Sites and Code to Code screens. Plain markup,
// usable from server and client components.

// Buttons that sit two to a row; an odd last one takes the whole row
export const btnGrid = 'grid grid-cols-2 gap-2.5 [&>:last-child:nth-child(odd)]:col-span-2'
export const gridBtn = 'btn btn-secondary h-auto min-h-[50px] px-2.5 py-1 whitespace-normal text-center leading-tight'
// Lime button in a phone header, the same height as the round search button
export const headerBtn = 'btn btn-primary h-[46px] pl-[11px] pr-[15px] gap-[5px]'
// Pale brand colour: the second choice on a screen
export const softBtn = 'btn text-[17px] bg-[color-mix(in_srgb,var(--color-brand)_45%,white)] text-[#131315] hover:bg-[color-mix(in_srgb,var(--color-brand)_65%,white)] dark:bg-[color-mix(in_srgb,var(--color-brand)_18%,transparent)] dark:text-neutral-50 dark:hover:bg-[color-mix(in_srgb,var(--color-brand)_28%,transparent)] disabled:opacity-50'
export const softDangerBtn = 'btn h-[50px] text-[17px] bg-[#FBEAE7] text-[#B42318] hover:bg-[#F6D9D4] dark:bg-red-500/15 dark:text-red-400 dark:hover:bg-red-500/25 disabled:opacity-50'

/** A screen's one big figure, straight on the page. */
export function Figure({ label, value }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="muted">{label}</span>
      <span className="text-[42px] font-semibold leading-none tracking-[-0.03em] tabular-nums break-words">{value}</span>
    </div>
  )
}

/** Label on the left (muted), value on the right. Use inside a .list-card. */
export function FactRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-4 min-h-[48px] py-1.5">
      <span className="muted shrink-0">{label}</span>
      <span className="min-w-0 font-semibold text-right tabular-nums break-words whitespace-pre-line">{value}</span>
    </div>
  )
}

/** Card with a label and an on/off switch; the whole card is the button. */
export function ToggleCard({ title, hint, checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className="card w-full min-h-[60px] px-4 py-2 flex items-center justify-between gap-3.5 text-left"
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

/** Horizontal bars, one per line, the first in the brand colour. rows: { key, label, note, value, text } */
export function BarList({ rows }) {
  const peak = Math.max(...rows.map(r => r.value), 1)
  return (
    <div className="card flex flex-col gap-3 p-4">
      {rows.map((r, i) => (
        <div key={r.key} className="flex flex-col gap-[5px]">
          <span className="flex justify-between gap-3 text-[15px]">
            <span className="min-w-0 break-words">{r.label} {r.note && <span className="muted tabular-nums">{r.note}</span>}</span>
            <span className="shrink-0 font-semibold tabular-nums">{r.text}</span>
          </span>
          <span className="block h-2.5 rounded-[5px] bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
            <span className={`block h-full rounded-[5px] ${i === 0 ? 'bg-brand' : 'bg-neutral-950 dark:bg-neutral-50'}`} style={{ width: `${(r.value / peak) * 100}%` }} />
          </span>
        </div>
      ))}
    </div>
  )
}
