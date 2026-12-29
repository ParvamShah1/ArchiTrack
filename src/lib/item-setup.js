// Item setup (Inventory → Set up items): helpers shared by server and client.
// Plain module — no server imports.

export const SHEET_MAX_ROWS = 1000
export const CODE_MAX = 80

const AXES = [
  { configKey: 'grades', field: 'grade', label: 'Code' },
  { configKey: 'measurements', field: 'measurement', label: 'Size' },
  { configKey: 'thicknesses', field: 'thickness', label: 'Thickness' },
]

/**
 * The single dimension a product type's items vary by, from its product
 * config: { configKey, field, label }. A type with nothing configured yet
 * starts on grades ("Code"). null when the type uses two or more dimensions
 * (size × thickness…) — those are set up on the stock grid, not the sheet.
 */
export function sheetAxis(config) {
  const used = AXES.filter(a => (config?.[a.configKey] || []).filter(Boolean).length > 0)
  if (used.length > 1) return null
  return used[0] || AXES[0]
}

/** Same rule as the inventory generator: "8x4", "8×4", "8 X 4" are one value. */
export function normalizeCode(v) {
  if (v == null) return ''
  return String(v).toLowerCase().replace(/\s+/g, '').replace(/[×✕✖xX*]/g, 'x')
}

/** A code as typed → trimmed, single spaces; '' if empty, multi-line or too long. */
export function cleanCode(text) {
  const s = String(text ?? '')
  if (/[\r\n\t]/.test(s.trim())) return ''
  const clean = s.trim().replace(/\s+/g, ' ')
  return clean.length > CODE_MAX ? '' : clean
}

/** Whole number >= 0 from typed text, or undefined. */
export function parseStock(text) {
  const s = String(text ?? '').trim()
  if (!/^\d{1,7}$/.test(s)) return undefined
  return Number(s)
}

/**
 * Rows pasted from Excel / typed as lines:  code [tab|,] stock [tab|,] low level [tab|,] other names…
 * Only the code is required. Returns [{ code, stock, level, names: [] }].
 */
export function parsePastedRows(text) {
  const out = []
  for (const line of String(text || '').split(/\r?\n/)) {
    if (!line.trim()) continue
    const cells = (line.includes('\t') ? line.split('\t') : line.split(',')).map(c => c.trim())
    const code = cleanCode(cells[0])
    if (!code) continue
    out.push({
      code,
      stock: cells[1] ?? '',
      level: cells[2] ?? '',
      names: cells.slice(3).filter(Boolean),
    })
  }
  return out
}
