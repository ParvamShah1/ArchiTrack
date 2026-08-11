'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { getUserRole } from './auth'
import { hasModule } from './modules'
import { MODULES } from '@/lib/modules'

// IFSC: 4-letter bank code, '0', then 6 alphanumeric (e.g. HDFC0001234)
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/

// Bank accounts belong to the paid accounting module and are owner-managed.
// Hiding the settings card is presentation — this is the actual gate.
async function guard() {
  if (!(await hasModule(MODULES.ACCOUNTING))) {
    return { error: 'The accounting module is not enabled for your business' }
  }
  const role = await getUserRole()
  if (role !== 'owner') return { error: 'Only owners can manage bank accounts' }
  return null
}

export async function getBankAccounts() {
  if (!(await hasModule(MODULES.ACCOUNTING))) return []

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return []

  const { data, error } = await supabase
    .from('tenant_bank_accounts')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: true })

  if (error) {
    console.error('Error fetching bank accounts:', error)
    return []
  }
  return data || []
}

export async function addBankAccount(formData) {
  const denied = await guard()
  if (denied) return denied

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const bank_name = formData.get('bank_name')?.trim()
  const account_number = formData.get('account_number')?.replace(/\s+/g, '')
  const ifsc = formData.get('ifsc')?.toUpperCase().replace(/\s+/g, '')
  const branch = formData.get('branch')?.trim()
  const account_holder = formData.get('account_holder')?.trim() || null

  if (!bank_name) return { error: 'Bank name is required' }
  if (!account_number || !/^[0-9]{6,20}$/.test(account_number)) {
    return { error: 'Enter a valid account number (6-20 digits)' }
  }
  if (!IFSC_RE.test(ifsc || '')) return { error: 'Invalid IFSC code (e.g. HDFC0001234)' }
  if (!branch) return { error: 'Branch is required' }

  const { error } = await supabase
    .from('tenant_bank_accounts')
    .insert([{ tenant_id: tenantId, bank_name, account_number, ifsc, branch, account_holder }])

  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  return { success: true }
}

export async function deleteBankAccount(id) {
  const denied = await guard()
  if (denied) return denied

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { error } = await supabase
    .from('tenant_bank_accounts')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/settings')
  return { success: true }
}
