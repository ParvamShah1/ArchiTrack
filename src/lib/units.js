// Rate-unit helpers shared by challan/quotation forms, actions and templates.
//
// Units: piece (default), sqft (plywood area), sqmtr (same area priced per
// square metre), rft (running foot), cft (cubic / ghan foot) — Indian timber
// convention:
//   CFT per piece = width(in) × thickness(in) × length(ft) ÷ 144

export const RATE_UNITS = ['piece', 'sqft', 'sqmtr', 'rft', 'cft']

// Measurements are written in feet ("8×4"), so a per-square-metre rate needs the
// area converted. 1 ft = 0.3048 m exactly, hence 1 sqft = 0.3048² sqm.
export const SQFT_TO_SQM = 0.09290304

export function sqftToSqm(areaSqft) {
  return areaSqft * SQFT_TO_SQM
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
  if (item.rate_unit === 'sqft' && item.area) return item.area
  if (item.rate_unit === 'sqmtr' && item.area) return sqftToSqm(item.area)
  if (item.rate_unit === 'rft' && item.wood) return item.wood.lengthFt
  if (item.rate_unit === 'cft' && item.wood?.cftPerPiece) return item.wood.cftPerPiece
  return 1
}
