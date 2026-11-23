// Salespersons (optional feature 'salespersons', see lib/features.js and
// database/add_salespersons.sql).
//
// Records keep the old free-text `salesperson` column (printed, searched,
// read by older app builds) and gain `salesperson_ids` (up to two people)
// for statistics. When the feature is on, forms send salesperson_ids and the
// text is written from the picked names.
//
// Not a 'use server' file: helpers take the caller's (RLS) Supabase client and
// a tenant id the caller already resolved.

import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'

export const MAX_SALESPERSONS_PER_RECORD = 2

export async function isSalespersonsEnabled() {
  return isFeatureEnabled(await getTenant(), 'salespersons')
}

/**
 * Validate salesperson ids posted by a form (FormData `salesperson_ids`,
 * repeated) and build the matching text, e.g. "Parin, Chintan".
 * Returns { ids, text } or throws on an unknown id.
 */
export async function resolveSalespersonIds(supabase, tenantId, rawIds) {
  const ids = [...new Set((rawIds || []).map(String).filter(Boolean))]
  if (ids.length > MAX_SALESPERSONS_PER_RECORD) {
    throw new Error(`Pick at most ${MAX_SALESPERSONS_PER_RECORD} salespersons`)
  }
  if (ids.length === 0) return { ids: [], text: null }

  const { data, error } = await supabase
    .from('salespersons')
    .select('id, name')
    .eq('tenant_id', tenantId)
    .in('id', ids)
  if (error) throw new Error(error.message)
  if ((data || []).length !== ids.length) throw new Error('Unknown salesperson selected')

  const byId = new Map(data.map(s => [s.id, s.name]))
  return { ids, text: ids.map(id => byId.get(id)).join(', ') }
}

/**
 * For display/printing: records linked to salespersons show the current
 * names from the list (so an old "RAJ" prints as "Raj" once matched).
 * Unlinked records keep their typed text. Mutates and returns `rows`.
 */
export async function attachSalespersonNames(supabase, tenantId, rows) {
  const list = Array.isArray(rows) ? rows : rows ? [rows] : []
  const ids = [...new Set(list.flatMap(r => r?.salesperson_ids || []))]
  if (ids.length === 0) return rows

  const { data } = await supabase
    .from('salespersons')
    .select('id, name')
    .eq('tenant_id', tenantId)
    .in('id', ids)
  const byId = new Map((data || []).map(s => [s.id, s.name]))

  for (const r of list) {
    const names = (r?.salesperson_ids || []).map(id => byId.get(id)).filter(Boolean)
    if (names.length) r.salesperson = names.join(', ')
  }
  return rows
}

/**
 * The salesperson fields to save on a site/challan/quotation from a form.
 * Feature on  → { salesperson_ids, salesperson } from the picked ids.
 * Feature off → { salesperson } from the typed text (old behaviour); ids untouched.
 * `hasTextColumn` is false for quotations (no text column there).
 */
export async function salespersonFieldsFromForm(supabase, tenantId, formData, { hasTextColumn = true } = {}) {
  if (await isSalespersonsEnabled()) {
    const { ids, text } = await resolveSalespersonIds(supabase, tenantId, formData.getAll('salesperson_ids'))
    if (!hasTextColumn) return { salesperson_ids: ids }
    // Nobody picked: keep an old typed name (not matched yet) instead of
    // wiping it — the picker sends it back as salesperson_legacy.
    if (ids.length === 0) {
      return { salesperson_ids: [], salesperson: formData.get('salesperson_legacy')?.trim() || null }
    }
    return { salesperson_ids: ids, salesperson: text }
  }
  return hasTextColumn ? { salesperson: formData.get('salesperson')?.trim() || null } : {}
}
