import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { istToday } from './ist'

// Merge Tailwind classes without conflicts
export function cn(...inputs) {
  return twMerge(clsx(inputs))
}

// Format a date for display in IST (matches our users' wall clock).
// Accepts a 'YYYY-MM-DD' string, an ISO timestamp, or a Date.
export function formatDate(date) {
  if (!date) return ''
  // For bare 'YYYY-MM-DD' strings, format as IST midnight to dodge UTC parse quirks.
  const d = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? new Date(`${date}T00:00:00+05:30`)
    : new Date(date)
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  })
}

// Format phone number
export function formatPhone(phone) {
  if (!phone) return ''
  return phone.replace(/(\d{5})(\d{5})/, '$1 $2')
}

// Today's date as 'YYYY-MM-DD' in **IST** (our users are exclusively Indian).
// Use this for date form defaults and any "today" comparison.
export function todayLocal() {
  return istToday()
}

// Auto-resize a <textarea> to fit its content. Wire to onInput (and call once
// after mount for pre-filled values). Used by single-line-looking item
// description fields that grow when the user adds lines via Shift+Enter.
export function autoGrowTextarea(el) {
  const node = el?.currentTarget || el?.target || el
  if (!node) return
  node.style.height = 'auto'
  node.style.height = `${node.scrollHeight}px`
}