// Kept here, not in src/lib: Tailwind only scans src/app and src/components.
const grey = { pill: 'bg-white/10 text-[#C9C7C7]', number: 'text-[#C9C7C7]' }
const red = { pill: 'bg-red-500/15 text-red-400', number: 'text-red-400' }

export const STATUS_STYLES = {
  slipping: { pill: 'bg-amber-500/15 text-amber-300', number: 'text-amber-300' },
  stopped: red,
  never: red,
  sometimes: { pill: 'bg-sky-500/15 text-sky-300', number: 'text-sky-300' },
  daily: { pill: 'bg-emerald-500/15 text-emerald-400', number: 'text-emerald-400' },
  off: grey,
  test: grey,
}
