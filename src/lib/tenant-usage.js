import { FEATURES } from '@/lib/features'

// Admin → Usage: turns the counts from admin_tenant_usage() into a status.
// Plain module, shared by the server page and the client list.

// Our own accounts: listed, but kept out of the status counts.
const TEST_TENANT_IDS = new Set([
  '49317799-05a9-455a-9ad8-fa877e1c73d7', // Swastika Ply & Laminates
  'e5700c5f-b2ca-4ad3-ba95-7e26bc6d755a', // Architrack
])

// In list order: the ones that need a call come first.
export const USAGE_STATUSES = [
  { key: 'slipping', label: 'Slipping', hint: 'No entry for 7+ days' },
  { key: 'stopped', label: 'Stopped', hint: 'No entry for 30+ days' },
  { key: 'never', label: 'Never started', hint: 'No entries yet' },
  { key: 'sometimes', label: 'Sometimes', hint: '1 to 4 of the last 7 days' },
  { key: 'daily', label: 'Daily', hint: '5+ of the last 7 days' },
  { key: 'off', label: 'Switched off', hint: 'Turned off by you' },
  { key: 'test', label: 'Test accounts', hint: 'Not in the other counts' },
]

export const statusInfo = (key) => USAGE_STATUSES.find(s => s.key === key)

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })
const istDay = (value) => dayFormat.format(new Date(value))

/** Whole days between an instant and today, both as IST dates. null if never. */
export function daysAgo(value, today = istDay(Date.now())) {
  if (!value) return null
  return Math.max(0, Math.round((Date.parse(today) - Date.parse(istDay(value))) / 86400000))
}

export function agoLabel(value) {
  const n = daysAgo(value)
  if (n === null) return 'Never'
  if (n === 0) return 'Today'
  if (n === 1) return 'Yesterday'
  return `${n} days ago`
}

export function usageStatus(t) {
  if (TEST_TENANT_IDS.has(t.id)) return 'test'
  if (!t.is_active) return 'off'
  const gap = daysAgo(t.last_entry)
  if (gap === null) return 'never'
  if (gap >= 30) return 'stopped'
  if (gap >= 7) return 'slipping'
  return t.days_7 >= 5 ? 'daily' : 'sometimes'
}

/** Adds `status` and puts the businesses that need attention first. */
export function withStatus(tenants) {
  const rank = new Map(USAGE_STATUSES.map((s, i) => [s.key, i]))
  return tenants
    .map(t => ({ ...t, status: usageStatus(t) }))
    .sort((a, b) =>
      rank.get(a.status) - rank.get(b.status) ||
      a.days_30 - b.days_30 ||
      a.name.localeCompare(b.name))
}

/** The last 30 IST days, oldest first: [{ day: 'YYYY-MM-DD', count }]. */
export function last30Days(days = {}) {
  const end = Date.parse(istDay(Date.now()))
  return Array.from({ length: 30 }, (_, i) => {
    const day = new Date(end - (29 - i) * 86400000).toISOString().slice(0, 10)
    return { day, count: Number(days[day]) || 0 }
  })
}

const label = (key) => FEATURES.find(f => f.key === key).label

// Keys match `feature` in admin_tenant_usage().
export const USAGE_FEATURES = [
  { key: 'challans', label: label('challans') },
  { key: 'quotations', label: label('quotations') },
  { key: 'payments', label: 'Payments' },
  { key: 'customers', label: 'New customers' },
  { key: 'sites', label: label('sites') },
  { key: 'inventory', label: 'Stock changes' },
  { key: 'purchases', label: label('purchases') },
  { key: 'code_to_code', label: label('code_to_code') },
]

/** tel: link, or null when there is no usable number. */
export function telHref(phone) {
  const digits = String(phone || '').split(/[,/]/)[0].replace(/[^\d+]/g, '')
  return digits.replace(/\D/g, '').length >= 8 ? `tel:${digits}` : null
}
