/**
 * On/off switch in its own white card: what it does on the left, the switch on
 * the right. A real checkbox underneath, so it works in a plain <form>
 * (name + defaultChecked) as well as controlled (checked + onChange).
 */
export default function ToggleCard({ title, hint, className = '', ...input }) {
  return (
    <label className={`card relative flex items-center justify-between gap-3.5 min-h-[60px] max-md:min-h-[54px] px-4 py-2 cursor-pointer ${className}`}>
      <span className="min-w-0 flex flex-col">
        <span className="text-[17px] max-md:text-[15px] font-semibold leading-tight break-words">{title}</span>
        {hint && <span className="row-sub">{hint}</span>}
      </span>
      <input type="checkbox" className="peer sr-only" {...input} />
      <span
        aria-hidden="true"
        className="shrink-0 w-[54px] h-8 p-1 rounded-2xl max-md:rounded-[16px] transition-colors bg-[#8B8B92] dark:bg-neutral-600 peer-checked:bg-neutral-950 dark:peer-checked:bg-neutral-950 peer-focus-visible:ring-2 peer-focus-visible:ring-brand peer-disabled:opacity-50 after:content-[''] after:block after:w-6 after:h-6 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-[22px] peer-checked:after:bg-brand"
      />
    </label>
  )
}
