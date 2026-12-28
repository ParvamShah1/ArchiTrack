'use client'

// Small filter/sort buttons above a list. options: [{ key, label }]
export default function Chips({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2 px-5 py-3 border-b border-neutral-200 dark:border-white/5">
      {options.map(o => (
        <button
          key={o.key}
          type="button"
          aria-pressed={value === o.key}
          onClick={() => onChange(o.key)}
          className={`px-3 min-h-[40px] sm:min-h-[34px] rounded-full text-sm font-medium border transition-colors ${
            value === o.key
              ? 'bg-brand text-brand-contrast border-brand'
              : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
