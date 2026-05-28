// Single source of truth for IST (Asia/Kolkata, UTC+5:30) date math.
// Our users are exclusively Indian retail businesses — every "today",
// "this month", "last 9 days" etc. on both client and server should follow
// IST wall-clock dates, not server-UTC dates.

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000

// Return the IST y/m/d/weekday parts of a JS Date.
// Works regardless of the system timezone the server runs under.
function istParts(date = new Date()) {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS)
  return {
    y: shifted.getUTCFullYear(),
    m: shifted.getUTCMonth(),       // 0-indexed
    d: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),   // 0 = Sunday
  }
}

// Format the IST wall-clock date as 'YYYY-MM-DD'.
export function istToday() {
  return istKeyFromDate(new Date())
}

export function istKeyFromDate(date) {
  const { y, m, d } = istParts(date)
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

// Build an IST-anchored date key by stepping `daysBack` days backwards from today (IST).
export function istKeyOffset(daysBack = 0, base = new Date()) {
  const { y, m, d, weekday } = istParts(base)
  // Construct a UTC midnight Date for the IST y/m/d, then step back.
  // We work in UTC here only to safely add/subtract days without DST quirks.
  const utcMid = new Date(Date.UTC(y, m, d - daysBack))
  return {
    iso: `${utcMid.getUTCFullYear()}-${String(utcMid.getUTCMonth() + 1).padStart(2, '0')}-${String(utcMid.getUTCDate()).padStart(2, '0')}`,
    weekday: utcMid.getUTCDay(),
    base: { y, m, d, weekday },
  }
}

// First day of the current IST month, as 'YYYY-MM-DD'.
export function istStartOfMonth(base = new Date()) {
  const { y, m } = istParts(base)
  return `${y}-${String(m + 1).padStart(2, '0')}-01`
}

// First day of the previous IST month, as 'YYYY-MM-DD'.
export function istStartOfPrevMonth(base = new Date()) {
  const { y, m } = istParts(base)
  const prev = new Date(Date.UTC(y, m - 1, 1))
  return `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, '0')}-01`
}

// Last day of the previous IST month, as 'YYYY-MM-DD'.
export function istEndOfPrevMonth(base = new Date()) {
  const { y, m } = istParts(base)
  // Day 0 of current month == last day of previous month.
  const last = new Date(Date.UTC(y, m, 0))
  return `${last.getUTCFullYear()}-${String(last.getUTCMonth() + 1).padStart(2, '0')}-${String(last.getUTCDate()).padStart(2, '0')}`
}

// IST date N days before today, as 'YYYY-MM-DD'.
export function istDaysAgo(n, base = new Date()) {
  return istKeyOffset(n, base).iso
}

// Normalize whatever shape Supabase gives back for a DATE column
// (string 'YYYY-MM-DD', longer ISO timestamp, or Date object) into 'YYYY-MM-DD'.
export function normalizeDateValue(value) {
  if (!value) return ''
  if (typeof value === 'string') return value.slice(0, 10)
  if (value instanceof Date) return istKeyFromDate(value)
  return String(value).slice(0, 10)
}
