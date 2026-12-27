// Sales per day as bars, today in the brand colour. `dark` is the black card
// on a computer; without it, the phone's white card (fewer lines, day numbers).
const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`

function short(n) {
  const trim = (v) => String(Math.round(v * 10) / 10)
  if (n >= 1e7) return `${trim(n / 1e7)} cr`
  if (n >= 1e5) return `${trim(n / 1e5)}L`
  if (n >= 1000) return `${trim(n / 1000)}k`
  return String(Math.round(n))
}

// A round step (1, 2, 2.5 or 5 × 10ⁿ) that fits the tallest bar in `lines` steps
function roundStep(peak, lines) {
  const raw = Math.max(peak, 1) / lines
  const base = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map(m => m * base).find(s => s >= raw - 1e-9)
}

/** days: [{ day, amount, date? }], oldest first; the last one is today. */
export default function DayChart({ days, dark = false }) {
  const plot = dark ? 140 : 130
  const lines = dark ? 4 : 2
  const step = roundStep(Math.max(...days.map(d => d.amount), 0), lines)
  const top = step * lines
  const ticks = Array.from({ length: lines + 1 }, (_, i) => i)
  const muted = dark ? 'text-[#B9B9BE]' : 'muted'

  return (
    <div role="img" aria-label={`Sales, last ${days.length} days: ${days.map(d => `${d.day} ${rupees(d.amount)}`).join(', ')}`} className={`flex ${dark ? 'gap-3.5' : 'gap-2'} tabular-nums`}>
      <div className={`relative shrink-0 ${dark ? 'w-[52px]' : 'w-10'}`} style={{ height: plot + 22 }}>
        {ticks.map(t => (
          <span key={t} className={`absolute right-0 text-[13px] max-md:text-[12px] leading-[18px] whitespace-nowrap ${muted}`} style={{ bottom: (t / lines) * plot - 9 }}>₹{short(t * step)}</span>
        ))}
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-2">
        <div className="relative">
          {ticks.map(t => (
            <span key={t} className={`absolute inset-x-0 h-px ${dark ? (t ? 'bg-[#303036]' : 'bg-[#6E6E76]') : (t ? 'bg-neutral-100 dark:bg-neutral-800' : 'bg-neutral-300 dark:bg-neutral-700')}`} style={{ bottom: (t / lines) * plot }} />
          ))}
          <div className={`relative grid auto-cols-fr grid-flow-col items-end ${dark ? 'gap-3.5' : 'gap-[3px]'}`}>
            {days.map((d, i) => {
              const last = i === days.length - 1
              return (
                <span key={i} title={`${d.day}: ${rupees(d.amount)}`} className="min-w-0 flex flex-col items-center justify-end gap-[5px]" style={{ height: plot + 22 }}>
                  {d.amount > 0 && (
                    <span className={`whitespace-nowrap ${dark ? `text-sm px-[3px] bg-[#131315] dark:bg-neutral-900 ${last ? 'text-white font-semibold' : 'text-[#D6D6DA] font-medium'}` : 'text-[13px] font-semibold leading-none'}`}>
                      {dark ? '₹' : ''}{short(d.amount)}
                    </span>
                  )}
                  <span
                    className={`w-full rounded-t-[5px] ${last ? 'bg-brand' : dark ? 'bg-[#4A4A52]' : 'bg-neutral-950 dark:bg-neutral-50'}`}
                    style={{ height: d.amount > 0 ? Math.max(Math.round((d.amount / top) * plot), 3) : 0 }}
                  />
                </span>
              )
            })}
          </div>
        </div>
        <div className={`grid auto-cols-fr grid-flow-col text-[13px] max-md:text-[12px] text-center ${dark ? 'gap-3.5' : 'gap-[3px]'} ${muted}`}>
          {days.map((d, i) => (
            <span key={i} className={i === days.length - 1 && dark ? 'text-white font-semibold' : ''}>
              {dark ? (i === days.length - 1 ? 'Today' : d.day) : (d.date ?? d.day)}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
