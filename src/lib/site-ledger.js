// A customer's ledger split by site, for the "Total and site-wise" PDF.
// Every challan, return and payment lands in exactly one group, so the group
// balances always add up to the account balance.

const num = (n) => Number(n) || 0
const sum = (rows, key) => rows.reduce((s, r) => s + num(r[key]), 0)

export const siteName = (s) => `${s.address || 'Site'}${s.flat_number ? `, ${s.flat_number}` : ''}`

/**
 * The site a payment belongs to: a site id, 'none' (its challans have no site)
 * or 'account' (not tied to one site: paid on account, or for several sites).
 */
function paymentSite(p) {
  if (p.site_id) return p.site_id
  const refs = p.challans_ref?.length ? p.challans_ref : p.challan ? [p.challan] : []
  const sites = [...new Set(refs.map(c => c.site_id || 'none'))]
  return sites.length === 1 ? sites[0] : 'account'
}

/**
 * [{ key, name, isSite, challans, returns, payments, billed, returned, paid, balance }],
 * sites A to Z, then challans without a site, then payments not tied to a site.
 * Sites with nothing in the period are left out. `names` renames the last two.
 */
export function groupLedgerBySite({ sites, challans, returns, payments, names = {} }) {
  const groups = new Map()
  const group = (key) => {
    if (!groups.has(key)) groups.set(key, { key, challans: [], returns: [], payments: [] })
    return groups.get(key)
  }
  for (const c of challans || []) group(c.site_id || 'none').challans.push(c)
  for (const r of returns || []) group(r.challan?.site_id || 'none').returns.push(r)
  for (const p of payments || []) group(paymentSite(p)).payments.push(p)

  const byId = new Map((sites || []).map(s => [s.id, s]))
  const order = (g) => (g.key === 'account' ? 2 : g.key === 'none' ? 1 : 0)
  return [...groups.values()]
    .map(g => {
      const isSite = order(g) === 0
      const site = byId.get(g.key)
      const billed = sum(g.challans, 'total_amount')
      const returned = sum(g.returns, 'total_amount')
      const paid = sum(g.payments, 'amount')
      return {
        ...g,
        isSite,
        name: g.key === 'account' ? names.account || 'Payments not tied to one site'
          : g.key === 'none' ? names.none || 'Challans without a site'
          : site ? siteName(site) : (g.challans[0]?.site_address || 'Other site'),
        billed, returned, paid,
        balance: billed - returned - paid,
      }
    })
    .sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name, undefined, { numeric: true }))
}
