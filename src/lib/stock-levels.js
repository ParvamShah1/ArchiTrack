// Stock alerts (feature 'stock_alerts'): helpers shared by server and client.
// Plain module — no server imports.
//
//   Out of stock: tracked (has a level) and total quantity <= 0
//   Low stock:    tracked and 0 < total quantity <= level (at the level counts)
// Totals are over all warehouses. Untracked items never alert.

export const STOCK_LEVEL_MAX = 1000000

/**
 * A level from typed text: a number > 0 (2 decimals at most), null for an
 * empty box (= stop tracking), or undefined if it isn't a valid level.
 */
export function parseStockLevel(text) {
  const s = String(text ?? '').trim()
  if (s === '') return null
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return undefined
  const n = Number(s)
  return n > 0 && n <= STOCK_LEVEL_MAX ? n : undefined
}

/** 'out' | 'low' | null for a total quantity against a level (null level = untracked). */
export function stockStatus(quantity, level) {
  if (level == null) return null
  const q = Number(quantity) || 0
  if (q <= 0) return 'out'
  if (q <= Number(level)) return 'low'
  return null
}

/** Quantities as people write them: whole numbers plain, otherwise up to 2 decimals. */
export function formatQty(n) {
  const v = Number(n) || 0
  return Number.isInteger(v) ? v.toLocaleString('en-IN') : v.toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

/** Most urgent first: lowest share of the level, then the bigger level, then name. */
export function byUrgency(a, b) {
  const ra = Math.max(0, Number(a.quantity) || 0) / Number(a.lowLevel)
  const rb = Math.max(0, Number(b.quantity) || 0) / Number(b.lowLevel)
  if (ra !== rb) return ra - rb
  if (Number(a.lowLevel) !== Number(b.lowLevel)) return Number(b.lowLevel) - Number(a.lowLevel)
  return a.realName.localeCompare(b.realName)
}
