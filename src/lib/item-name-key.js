// Item names (feature 'item_aliases'): helpers shared by server and client.
// Plain module — no server imports — so forms can use it too.

export const ITEM_NAME_MAX = 120

/**
 * Product identity an item name belongs to: type + company + grade + size +
 * thickness, the same in every warehouse. Must match the SQL function
 * public.item_product_key (database/add_item_names.sql).
 */
export function productKey(inv) {
  return [inv?.product_type, inv?.company_id, inv?.grade, inv?.measurement, inv?.thickness]
    .map(v => (v == null ? '' : String(v).trim()))
    .join('|')
    .toLowerCase()
}

/**
 * The company's part of an item name: its name, or '' when the company has
 * "Show company name on items" switched off (companies.show_name_on_items,
 * e.g. a placeholder company called "Sample Set"). Same rule as the SQL
 * function public.po_line_name.
 */
export function itemCompanyName(company) {
  return company?.show_name_on_items === false ? '' : (company?.name || '')
}

/** The real stock name, as challans have always filled it in. */
export function realItemName(inv) {
  return [itemCompanyName(inv?.company), inv?.product_type, inv?.grade, inv?.measurement, inv?.thickness]
    .filter(Boolean)
    .join(' ')
}

/**
 * A usable item name from typed text, or '' if it can't be one: trimmed,
 * single spaces, one line, at most ITEM_NAME_MAX characters.
 */
export function cleanItemName(text) {
  const s = String(text ?? '')
  if (/[\r\n]/.test(s.trim())) return ''
  const clean = s.trim().replace(/\s+/g, ' ')
  return clean.length > ITEM_NAME_MAX ? '' : clean
}

export function sameName(a, b) {
  return String(a ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
    === String(b ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
}
