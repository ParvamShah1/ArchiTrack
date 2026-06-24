// Roman -> Devanagari (Hindi) phonetic transliteration.
// Uses Google Input Tools (the engine behind Google's transliteration). Server-side only.
// We convert word-by-word so numbers, punctuation and separators are preserved verbatim,
// and so a single bad word can't drop the whole address.

const ENDPOINT = 'https://inputtools.google.com/request'

async function transliterateWord(word, signal) {
  const url = `${ENDPOINT}?text=${encodeURIComponent(word)}&itc=hi-t-i0-und&num=1&cp=0&cs=1&ie=utf-8&oe=utf-8`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`inputtools ${res.status}`)
  const data = await res.json()
  // Shape: ["SUCCESS", [[ "word", ["देवनागरी", ...], ... ]]]
  if (data?.[0] !== 'SUCCESS') throw new Error('inputtools failed')
  const suggestions = data?.[1]?.[0]?.[1]
  if (Array.isArray(suggestions) && suggestions[0]) return suggestions[0]
  return word
}

/**
 * Transliterate a free-text address (e.g. "Shop 12, MG Road") to Devanagari.
 * Returns the Hindi string, or null if there's nothing to convert or the service is unreachable.
 * Never throws.
 */
export async function transliterateToHindi(text) {
  const input = (text || '').trim()
  if (!input) return null

  // Abort the whole conversion if it takes too long, so saving a challan never hangs.
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)

  try {
    // Split keeping the whitespace separators so we can rejoin exactly as typed.
    const tokens = input.split(/(\s+)/)
    const out = await Promise.all(
      tokens.map(async (tok) => {
        if (/^\s+$/.test(tok) || tok === '') return tok
        // Only send tokens that contain Latin letters; keep pure numbers/punctuation as-is.
        if (!/[A-Za-z]/.test(tok)) return tok
        try {
          return await transliterateWord(tok, controller.signal)
        } catch {
          return tok // keep the original token on per-word failure
        }
      })
    )
    const result = out.join('').trim()
    return result || null
  } catch {
    return null // service unreachable / timed out -> caller falls back to English
  } finally {
    clearTimeout(timeout)
  }
}
