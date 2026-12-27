// The main figure at the top of a screen: a label with a large amount under it.
// `bad` = money still due.
export const dueText = 'text-[#B42318] dark:text-red-400'

export default function Figure({ label, value, bad = false, aside = null }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between gap-3">
        <span className="muted">{label}</span>
        {aside}
      </span>
      <span className={`text-[42px] max-md:text-[30px] font-semibold leading-none tracking-[-0.03em] tabular-nums break-words ${bad ? dueText : ''}`}>{value}</span>
    </div>
  )
}
