// Site laminate rate: typed freely ("120/sqft", "1250 per sheet", "as discussed").
// rate_text = exactly what was typed (shown and printed); rate = its number
// part, kept so older app builds and any numeric use still work.

/** Number part of a typed rate: "₹1,250/sheet" → 1250, "as discussed" → null. */
export function parseRateNumber(text) {
  const m = String(text ?? '').replace(/,/g, '').match(/\d+(?:\.\d+)?/)
  return m ? parseFloat(m[0]) : null
}

/**
 * The rate exactly as typed, or '' if none. Falls back to the number when the
 * typed text no longer matches it (an older app build changed only the number).
 */
export function rateInputValue(laminate) {
  const text = laminate?.rate_text?.trim()
  const num = laminate?.rate == null ? null : Number(laminate.rate)
  if (text && parseRateNumber(text) === num) return text
  return num == null ? '' : String(num)
}

const NUMBER = '\\d[\\d,]*(?:\\.\\d+)?'

/** Saved discount text → the form's { value, unit: 'percent' | 'sheet' }. */
export function splitDiscount(text) {
  const t = String(text ?? '').trim()
  const sheet = t.match(new RegExp(`^(?:₹|Rs\\.?)?\\s*(${NUMBER})\\s*(?:/|per)\\s*sheet$`, 'i'))
  if (sheet) return { value: sheet[1], unit: 'sheet' }
  const percent = t.match(new RegExp(`^(${NUMBER})\\s*%$`))
  return { value: percent ? percent[1] : t, unit: 'percent' }
}

/** The form's number and unit → the text to save. Other text stays as typed. */
export function joinDiscount(value, unit) {
  const t = String(value ?? '').trim()
  const number = t.match(new RegExp(`^(?:₹\\s*)?(${NUMBER})$`))
  if (!number) return t
  if (unit === 'sheet') return `₹${number[1]} per sheet`
  return t.startsWith('₹') ? t : `${number[1]}%`
}

/**
 * Discount for display/PDF, or null if none. Typed freely; a bare number is a
 * percentage ("10" → "10%").
 */
export function formatLaminateDiscount(laminate, currency = '₹') {
  const text = laminate?.discount?.trim()
  if (!text) return null
  if (/^\d+(\.\d+)?$/.test(text)) return `${text}%`
  return currency === '₹' ? text : text.replace(/₹\s*/g, currency)
}

/**
 * Rate for display/PDF, or null if none. Starts with a digit → currency
 * prefixed ("120/sqft" → "₹120/sqft"); otherwise shown as typed.
 * `currency` is 'Rs ' for the PDF (its font has no ₹).
 */
export function formatLaminateRate(laminate, currency = '₹') {
  let value = rateInputValue(laminate)
  if (!value) return null
  // The PDF font has no ₹ glyph — print a typed ₹ as "Rs"
  if (currency !== '₹') value = value.replace(/₹\s*/g, currency)
  if (/^\d+(\.\d+)?$/.test(value)) return `${currency}${Number(value).toLocaleString('en-IN')}`
  return /^\d/.test(value) ? `${currency}${value}` : value
}
