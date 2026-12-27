// Small pieces shared by the report screens (Overview, Sales report,
// Salespersons). Plain markup, usable from server and client components.

/** The screen's one big figure, straight on the page. */
export function Figure({ label, value, className = '' }) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <span className="muted">{label}</span>
      <span className="text-[42px] max-md:text-[30px] font-semibold leading-none tracking-[-0.03em] tabular-nums break-words">{value}</span>
    </div>
  )
}

/** Figure card for a row of totals on a computer. */
export function Tile({ label, value, hint, bad = false }) {
  return (
    <div className="card flex-1 basis-40 min-w-0 flex flex-col gap-1 px-5 py-4">
      <span className="muted">{label}</span>
      <span className={`text-[27px] max-md:text-[20px] font-semibold leading-[1.15] tracking-tight tabular-nums break-words ${bad ? 'text-red-700 dark:text-red-400' : ''}`}>{value}</span>
      {hint && <span className="row-sub">{hint}</span>}
    </div>
  )
}

/** Label on the left (muted), figure on the right. Use inside a .list-card. */
export function FactRow({ label, value, hint }) {
  return (
    <div className="flex items-center justify-between gap-4 min-h-[48px] max-md:min-h-[44px] py-1.5">
      <span className="min-w-0 flex flex-col">
        <span className="muted">{label}</span>
        {hint && <span className="row-sub">{hint}</span>}
      </span>
      <span className="font-semibold text-right tabular-nums break-words">{value}</span>
    </div>
  )
}

/** Horizontal bars, one per line. rows: { key, label, note?, value, text, on? } */
export function BarList({ rows, className = '' }) {
  const peak = Math.max(...rows.map(r => r.value), 1)
  return (
    <div className={`card flex flex-col gap-3 p-4 ${className}`}>
      {rows.map(r => (
        <div key={r.key} className="flex flex-col gap-[5px]">
          <span className="flex justify-between gap-3 text-[15px] max-md:text-[13px]">
            <span className="min-w-0 break-words">{r.label}{r.note && <span className="muted"> {r.note}</span>}</span>
            <span className="shrink-0 font-semibold tabular-nums">{r.text}</span>
          </span>
          <span className="block h-2.5 rounded-[5px] bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
            <span
              className={`block h-full rounded-[5px] ${r.on ? 'bg-brand' : 'bg-neutral-950 dark:bg-neutral-50'}`}
              style={{ width: `${r.value > 0 ? Math.max((r.value / peak) * 100, 2) : 0}%` }}
            />
          </span>
        </div>
      ))}
    </div>
  )
}
