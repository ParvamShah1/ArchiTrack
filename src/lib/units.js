// Rate-unit helpers shared by challan/quotation forms, actions and templates.
//
// Units: piece (default), sqft (plywood area), sqmtr (same area priced per
// square metre), rft (running foot), cft (cubic / ghan foot) — Indian timber
// convention:
//   CFT per piece = width(in) × thickness(in) × length(ft) ÷ 144

export const RATE_UNITS = ['piece', 'sqft', 'sqmtr', 'rft', 'cft']

// Sheets are sold by nominal feet ("8×4") but made to standard metric sizes
// slightly larger than the exact conversion (8 ft = 2440 mm, not 2438.4).
// sqft stays nominal (8×4 = 32); sqmtr uses the real sheet (2.44 × 1.22 = 2.9768).
// Sides not listed fall back to the exact 1 ft = 304.8 mm.
const SHEET_SIDE_MM = { 10: 3050, 8: 2440, 7: 2140, 6: 1840, 4: 1220, 3: 920, 2.5: 762 }

function sideMetres(ft) {
  return (SHEET_SIDE_MM[ft] ?? ft * 304.8) / 1000
}

// Parse "8×4" / "7x2.5" style sizes (in feet) into { sqft, sqm } per piece, or
// null when the text has no usable measurement.
export function parseArea(text) {
  if (!text) return null
  const m = String(text).match(/(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)/)
  if (!m) return null
  const a = parseFloat(m[1])
  const b = parseFloat(m[2])
  if (!a || !b) return null
  return { sqft: a * b, sqm: sideMetres(a) * sideMetres(b) }
}

export function normalizeRateUnit(unit) {
  return RATE_UNITS.includes(unit) ? unit : 'piece'
}

export function rateUnitSuffix(unit) {
  return unit && unit !== 'piece' ? `/${unit}` : ''
}

// Wood dimensions from a description like "2×0.5 BTC Londa 8ft":
//   section  = "2×0.5"  (width × thickness in inches, optional)
//   length   = "8ft"    (feet — REQUIRED; its presence marks the item as wood)
// Returns { lengthFt, cftPerPiece|null } or null when no length marker found.
export function parseWood(text) {
  if (!text) return null
  const t = String(text)
  const lenM = t.match(/(\d+(?:\.\d+)?)\s*(?:ft|feet)\b/i)
  if (!lenM) return null
  const lengthFt = parseFloat(lenM[1])
  if (!lengthFt) return null

  let cftPerPiece = null
  const secM = t.match(/(\d+(?:\.\d+)?)\s*[×xX*]\s*(\d+(?:\.\d+)?)/)
  if (secM) {
    const w = parseFloat(secM[1])
    const th = parseFloat(secM[2])
    if (w && th) cftPerPiece = (w * th * lengthFt) / 144
  }
  return { lengthFt, cftPerPiece }
}

// Units a given item can be priced in. Wood (a "…ft" length present)
// replaces the area options — a 2×0.5 section must not be read as plywood area.
export function availableRateUnits({ area, wood }) {
  if (wood) return wood.cftPerPiece ? ['piece', 'rft', 'cft'] : ['piece', 'rft']
  if (area) return ['piece', 'sqft', 'sqmtr']
  return ['piece']
}

// Keep a requested unit only when the item supports it; else fall back to piece.
export function resolveRateUnit(unit, { area, wood }) {
  const u = normalizeRateUnit(unit)
  return availableRateUnits({ area, wood }).includes(u) ? u : 'piece'
}

// ₹ per piece multiplier for a unit (rate × factor = per-piece price).
export function perPieceFactor(item) {
  if (item.rate_unit === 'sqft' && item.area) return item.area.sqft
  if (item.rate_unit === 'sqmtr' && item.area) return item.area.sqm
  if (item.rate_unit === 'rft' && item.wood) return item.wood.lengthFt
  if (item.rate_unit === 'cft' && item.wood?.cftPerPiece) return item.wood.cftPerPiece
  return 1
}

// Per-unit rate after a line discount: 'amount' is rupees off each unit,
// 'percentage' is a percent off the rate. Same math the amount is computed from.
export function discountedRate(rate, discountType, discountValue) {
  const r = parseFloat(rate) || 0
  const d = parseFloat(discountValue) || 0
  return discountType === 'percentage'
    ? Math.max(0, r * (1 - d / 100))
    : Math.max(0, r - d)
}
