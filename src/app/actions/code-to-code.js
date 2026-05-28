'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'

const REVALIDATE_PATH = '/dashboard/code-to-code'

// ── Parties ──

export async function getParties() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('parties')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('name')

  if (error) {
    console.error('Error fetching parties:', error)
    return []
  }

  return data
}

const PARTIES_PAGE_SIZE = 50

export async function getPartiesPage({ page = 1, search = '', pageSize = PARTIES_PAGE_SIZE } = {}) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * pageSize
  const to = from + pageSize - 1

  let query = supabase
    .from('parties')
    .select('*', { count: 'estimated' })
    .eq('tenant_id', tenantId)

  if (search) {
    const cleaned = search.replace(/[%_,()]/g, '').trim()
    if (cleaned) query = query.ilike('name', `%${cleaned}%`)
  }

  const { data, count, error } = await query.order('name').range(from, to)
  if (error) {
    console.error('Error fetching parties page:', error)
    return { data: [], count: 0, page: safePage, pageSize }
  }
  return { data: data || [], count: count || 0, page: safePage, pageSize }
}

export async function createParty(formData) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { error } = await supabase
    .from('parties')
    .insert([{
      tenant_id: tenantId,
      name: formData.get('name'),
      phone: formData.get('phone') || null
    }])

  if (error) return { error: error.message }

  revalidatePath(REVALIDATE_PATH)
  return { success: true }
}

export async function updateParty(id, formData) {
  const supabase = await createClient()

  const { error } = await supabase
    .from('parties')
    .update({
      name: formData.get('name'),
      phone: formData.get('phone') || null,
      updated_at: new Date().toISOString()
    })
    .eq('id', id)

  if (error) return { error: error.message }

  revalidatePath(REVALIDATE_PATH)
  return { success: true }
}

export async function deleteParty(id) {
  const supabase = await createClient()

  const { error } = await supabase
    .from('parties')
    .delete()
    .eq('id', id)

  if (error) return { error: error.message }

  revalidatePath(REVALIDATE_PATH)
  return { success: true }
}

// ── Panels ──

export async function getPanels() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('panels')
    .select('*, party:parties(id, name)')
    .eq('tenant_id', tenantId)
    .order('panel_no')

  if (error) {
    console.error('Error fetching panels:', error)
    return []
  }

  return data
}

const PANELS_PAGE_SIZE = 50

export async function getPanelsPage({ page = 1, search = '', pageSize = PANELS_PAGE_SIZE } = {}) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * pageSize
  const to = from + pageSize - 1

  let query = supabase
    .from('panels')
    .select('*, party:parties(id, name)', { count: 'estimated' })
    .eq('tenant_id', tenantId)

  if (search) {
    const cleaned = search.replace(/[%_,()]/g, '').trim()
    if (cleaned) query = query.or(`panel_no.ilike.%${cleaned}%,design_code.ilike.%${cleaned}%`)
  }

  const { data, count, error } = await query.order('panel_no').range(from, to)
  if (error) {
    console.error('Error fetching panels page:', error)
    return { data: [], count: 0, page: safePage, pageSize }
  }
  return { data: data || [], count: count || 0, page: safePage, pageSize }
}

export async function createPanel(formData) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { error } = await supabase
    .from('panels')
    .insert([{
      tenant_id: tenantId,
      panel_no: formData.get('panel_no'),
      design_code: formData.get('design_code'),
      party_id: formData.get('party_id')
    }])

  if (error) {
    if (error.code === '23505') {
      return { error: 'A panel with this number already exists' }
    }
    return { error: error.message }
  }

  revalidatePath(REVALIDATE_PATH)
  return { success: true }
}

export async function updatePanel(id, formData) {
  const supabase = await createClient()

  const { error } = await supabase
    .from('panels')
    .update({
      panel_no: formData.get('panel_no'),
      design_code: formData.get('design_code'),
      party_id: formData.get('party_id'),
      updated_at: new Date().toISOString()
    })
    .eq('id', id)

  if (error) {
    if (error.code === '23505') {
      return { error: 'A panel with this number already exists' }
    }
    return { error: error.message }
  }

  revalidatePath(REVALIDATE_PATH)
  return { success: true }
}

export async function deletePanel(id) {
  const supabase = await createClient()

  const { error } = await supabase
    .from('panels')
    .delete()
    .eq('id', id)

  if (error) return { error: error.message }

  revalidatePath(REVALIDATE_PATH)
  return { success: true }
}

export async function searchPanels(query) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  if (!query || query.length < 1) return []

  const { data, error } = await supabase
    .from('panels')
    .select('*, party:parties(id, name)')
    .eq('tenant_id', tenantId)
    .or(`panel_no.ilike.%${query}%,design_code.ilike.%${query}%`)
    .order('panel_no')
    .limit(20)

  if (error) {
    console.error('Error searching panels:', error)
    return []
  }

  return data
}
