// Customer GSTIN: helpers shared by server and client. Plain module.
//
// Format: 2-digit state code + 10-char PAN + entity no. + 'Z' + check char,
// e.g. 27AAPFU0939F1ZV. 15 characters, upper case.

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/

/** For the input's pattern attribute (lower case is fixed up on save). */
export const GSTIN_INPUT_PATTERN = '[0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][1-9A-Za-z][Zz][0-9A-Za-z]'

/** Typed text → upper case, no spaces/dashes. '' when empty. */
export function cleanGstin(text) {
  return String(text ?? '').replace(/[\s-]+/g, '').toUpperCase()
}

/** { gstin } (null when empty) or { error } for a typed GSTIN. */
export function parseGstin(text) {
  const g = cleanGstin(text)
  if (!g) return { gstin: null }
  if (!GSTIN_REGEX.test(g)) return { error: 'GSTIN should be 15 characters, like 27AAPFU0939F1ZV' }
  return { gstin: g }
}
