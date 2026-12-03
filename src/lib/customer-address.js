// Customer address (Area, City, Station): helpers shared by server and client.
// Plain module — no server imports.

export const CUSTOMER_ADDRESS_MAX = 120

/** "Andheri, Mumbai · Stn: Bhiwandi" — '' when nothing is filled in. */
export function customerPlace(c) {
  const place = [c?.area, c?.city].map(v => String(v ?? '').trim()).filter(Boolean).join(', ')
  const station = String(c?.station ?? '').trim()
  return [place, station && `Stn: ${station}`].filter(Boolean).join(' · ')
}
