'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { getUserRole } from './auth'
import { hasModule } from './modules'
import { MODULES } from '@/lib/modules'
import { GST_UNITS } from '@/lib/gst'

// Product master belongs to the paid accounting module; owners manage it.
async function guard() {
  if (!(await hasModule(MODULES.ACCOUNTING))) {
    return { error: 'The accounting module is not enabled for your business' }
  }
  const role = await getUserRole()
  if (role !== 'owner') return { error: 'Only owners can manage products' }
  return null
}

export async function getAccountingProducts() {
  if (!(await hasModule(MODULES.ACCOUNTING))) return []

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return []

  const { data, error } = await supabase
    .from('accounting_products')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('name', { ascending: true })

  if (error) {
    console.error('Error fetching accounting products:', error)
    return []
  }
  return data || []
}

function parseProduct(formData) {
  const name = formData.get('name')?.trim()
  const hsn_sac = formData.get('hsn_sac')?.trim()
  const unit = formData.get('unit')
  const gst_rate = parseFloat(formData.get('gst_rate'))
  if (!name) return { error: 'Product name is required' }
  // HSN is 4/6/8 digits; SAC is 6 digits
  if (!/^[0-9]{4,8}$/.test(hsn_sac || '')) return { error: 'HSN/SAC must be 4 to 8 digits' }
  if (!GST_UNITS.some(u => u.code === unit)) return { error: 'Select a valid unit' }
  if (!Number.isFinite(gst_rate) || gst_rate < 0 || gst_rate > 100) return { error: 'Select a valid GST rate' }
  return { product: { name, hsn_sac, unit, gst_rate } }
}

export async function addAccountingProduct(formData) {
  const denied = await guard()
  if (denied) return denied

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const parsed = parseProduct(formData)
  if (parsed.error) return { error: parsed.error }

  const { error } = await supabase
    .from('accounting_products')
    .insert([{ tenant_id: tenantId, ...parsed.product }])

  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  return { success: true }
}

export async function updateAccountingProduct(id, formData) {
  const denied = await guard()
  if (denied) return denied

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const parsed = parseProduct(formData)
  if (parsed.error) return { error: parsed.error }

  const { error } = await supabase
    .from('accounting_products')
    .update({ ...parsed.product, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  return { success: true }
}

export async function deleteAccountingProduct(id) {
  const denied = await guard()
  if (denied) return denied

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { error } = await supabase
    .from('accounting_products')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  return { success: true }
}
