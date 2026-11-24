import { istToday } from '@/lib/ist'

// Date ranges for the salesperson statistics, in IST ('YYYY-MM-DD').

const pad = (n) => String(n).padStart(2, '0')
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate() // m is 1-12
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)

export const PERIODS = [
  { key: 'this_month', label: 'This month' },
  { key: 'last_month', label: 'Last month' },
  { key: 'last_3', label: 'Last 3 months' },
  { key: 'this_fy', label: 'This financial year' },
  { key: 'custom', label: 'Custom' },
]

/** { key, label, from, to } from ?period=&from=&to= (defaults to this month). */
export function resolvePeriod(params = {}) {
  const today = istToday()
  const [y, m] = today.split('-').map(Number)
  let key = PERIODS.some(p => p.key === params.period) ? params.period : 'this_month'
  if (key === 'custom' && !(isDate(params.from) && isDate(params.to))) key = 'this_month'
  let from, to

  if (key === 'last_month') {
    const ly = m === 1 ? y - 1 : y
    const lm = m === 1 ? 12 : m - 1
    from = ymd(ly, lm, 1)
    to = ymd(ly, lm, lastDay(ly, lm))
  } else if (key === 'last_3') {
    const start = new Date(Date.UTC(y, m - 3, 1))
    from = ymd(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)
    to = today
  } else if (key === 'this_fy') {
    // Indian financial year: 1 April – 31 March
    const fyStart = m >= 4 ? y : y - 1
    from = ymd(fyStart, 4, 1)
    to = today
  } else if (key === 'custom') {
    from = params.from <= params.to ? params.from : params.to
    to = params.from <= params.to ? params.to : params.from
  } else {
    from = ymd(y, m, 1)
    to = today
  }

  const label = PERIODS.find(p => p.key === key)?.label || 'This month'
  return { key, label, from, to }
}

/** Query string for links that keep the chosen period. */
export function periodQuery({ key, from, to }) {
  return key === 'custom' ? `period=custom&from=${from}&to=${to}` : `period=${key}`
}

export function inr(n) {
  const v = Number(n) || 0
  if (Math.abs(v) >= 10000000) return `₹${(v / 10000000).toFixed(2)} Cr`
  if (Math.abs(v) >= 100000) return `₹${(v / 100000).toFixed(2)} L`
  return `₹${Math.round(v).toLocaleString('en-IN')}`
}
