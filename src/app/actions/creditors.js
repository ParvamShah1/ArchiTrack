'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { featureOffError } from '@/lib/feature-guard'
import { revalidatePath } from 'next/cache'
import { can, permissionError } from '@/lib/permission-guard'
import { hasModule } from './modules'
import { MODULES } from '@/lib/modules'
import { cleanGstin } from '@/lib/gstin'
import { stateNameFromCode, validateAccountingParty } from '@/lib/gst'

const CREDITORS_PAGE_SIZE = 50

const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/

/**
 * "Use this supplier for Accounting" on the creditor form → { fields } to save,
 * or { error }. A form without the section leaves the saved details alone.
 */
async function accountingFieldsFrom(formData) {
  if (!formData.has('accounting_section')) return { fields: {} }
  if (formData.get('is_accounting') !== 'true') return { fields: { is_accounting: false } }
  if (!(await hasModule(MODULES.ACCOUNTING))) return { error: 'The accounting module is not enabled for your business' }

  const t = (k) => String(formData.get(k) ?? '').trim() || null
  const gstin = cleanGstin(formData.get('gstin')) || null
  const withPan = !gstin && formData.get('tax_id_type') === 'pan'
  const fields = {
    is_accounting: true,
    gstin,
    firm_name: t('firm_name'),
    pan: withPan ? t('pan')?.toUpperCase() || null : null,
    address_line1: t('address_line1'),
    address_line2: t('address_line2'),
    city: t('city'),
    state_code: t('state_code'),
    pincode: t('pincode'),
  }
  fields.state = stateNameFromCode(fields.state_code)
  if (withPan && !fields.pan) return { error: 'Enter the PAN, or pick Not registered' }
  if ((gstin || fields.pan) && !fields.city) return { error: 'Enter the city' }
  const invalid = validateAccountingParty({ ...fields, city: fields.city || '' })
  if (invalid) return { error: invalid }

  const days = t('credit_days')
  if (days !== null && !(Number.isInteger(Number(days)) && Number(days) >= 0 && Number(days) <= 365)) {
    return { error: 'Credit days must be a whole number up to 365' }
  }
  fields.credit_days = days === null ? null : Number(days)

  fields.bank_details = null
  if (formData.get('has_bank') === 'true') {
    const bank = {
      bank_name: t('bank_name'),
      account_number: String(formData.get('bank_account_number') || '').replace(/\s+/g, ''),
      ifsc: String(formData.get('bank_ifsc') || '').toUpperCase().replace(/\s+/g, ''),
      account_holder: t('bank_account_holder'),
    }
    if (!bank.bank_name) return { error: 'Enter the bank name' }
    if (!/^[0-9]{6,20}$/.test(bank.account_number)) return { error: 'Enter a valid account number (6-20 digits)' }
    if (!IFSC_RE.test(bank.ifsc)) return { error: 'Enter a valid IFSC, like HDFC0001234' }
    fields.bank_details = bank
  }

  // Only from people who can see accounting balances
  if (formData.has('accounting_ob_type') && await can('accounting.ledger')) {
    const type = t('accounting_ob_type')
    const amount = Number(formData.get('accounting_ob_amount'))
    const date = t('accounting_ob_date')
    if (type && !['debit', 'credit'].includes(type)) return { error: 'Pick the type of opening balance' }
    if (type && !(amount > 0)) return { error: 'Enter the opening balance amount' }
    if (type && !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return { error: 'Enter the as on date' }
    fields.accounting_ob_type = type
    fields.accounting_ob_amount = type ? amount : null
    fields.accounting_ob_date = type ? date : null
  }
  return { fields }
}

// A creditor for the browser: bank details only for people who can edit it,
// the accounting opening balance only for people who can see balances.
async function withoutPrivate(rows) {
  const [canEdit, canLedger] = await Promise.all([can('creditors.edit'), can('accounting.ledger')])
  return rows.map(({ bank_details, accounting_ob_type, accounting_ob_amount, accounting_ob_date, ...c }) => ({
    ...c,
    ...(canEdit && { bank_details }),
    ...(canLedger && { accounting_ob_type, accounting_ob_amount, accounting_ob_date }),
  }))
}

export async function getCreditors() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('creditors')
    .select('id, name, phone, gstin')
    .eq('tenant_id', tenantId)
    .order('name')

  if (error) {
    console.error('Error fetching creditors:', error)
    return []
  }
  return data
}

export async function getCreditorsPage({ page = 1, search = '', pageSize = CREDITORS_PAGE_SIZE } = {}) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * pageSize
  const to = from + pageSize - 1

  let query = supabase
    .from('creditors')
    .select('*', { count: 'estimated' })
    .eq('tenant_id', tenantId)

  if (search) {
    const cleaned = search.replace(/[%_,()]/g, '').trim()
    if (cleaned) query = query.ilike('name', `%${cleaned}%`)
  }

  const { data, count, error } = await query.order('name').range(from, to)
  if (error) {
    console.error('Error fetching creditors page:', error)
    return { data: [], count: 0, page: safePage, pageSize }
  }
  return { data: await withoutPrivate(data || []), count: count || 0, page: safePage, pageSize }
}

export async function getCreditor(id) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('creditors')
    .select('*')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .single()

  if (error) {
    console.error('Error fetching creditor:', error)
    return null
  }
  return (await withoutPrivate([data]))[0]
}

export async function createCreditor(formData) {
  const featureOff = await featureOffError('creditors')
  if (featureOff) return { error: featureOff }
  const denied = await permissionError('creditors.create')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const name = (formData.get('name') || '').trim()
  if (!name) return { error: 'Name is required' }

  const accounting = await accountingFieldsFrom(formData)
  if (accounting.error) return { error: accounting.error }

  const { error } = await supabase
    .from('creditors')
    .insert([{
      tenant_id: tenantId,
      name,
      phone: formData.get('phone') || null,
      gstin: (formData.get('gstin') || '').trim() || null,
      ...accounting.fields,
    }])

  if (error) return { error: error.message }
  revalidatePath('/dashboard/creditors')
  revalidatePath('/dashboard/code-to-code')
  return { success: true }
}

export async function updateCreditor(id, formData) {
  const featureOff = await featureOffError('creditors')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const denied = await permissionError('creditors.edit')
  if (denied) return { error: denied }

  const name = (formData.get('name') || '').trim()
  if (!name) return { error: 'Name is required' }

  const accounting = await accountingFieldsFrom(formData)
  if (accounting.error) return { error: accounting.error }

  const { error } = await supabase
    .from('creditors')
    .update({
      name,
      phone: formData.get('phone') || null,
      gstin: (formData.get('gstin') || '').trim() || null,
      ...accounting.fields,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }
  revalidatePath('/dashboard/creditors')
  revalidatePath(`/dashboard/creditors/${id}`)
  revalidatePath('/dashboard/code-to-code')
  return { success: true }
}

export async function deleteCreditor(id) {
  const featureOff = await featureOffError('creditors')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const denied = await permissionError('creditors.delete')
  if (denied) return { error: denied }

  const { error } = await supabase
    .from('creditors')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }
  revalidatePath('/dashboard/creditors')
  revalidatePath('/dashboard/code-to-code')
  return { success: true }
}

// ── Creditor products (name + rate) ──

export async function getCreditorProducts(creditorId) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('creditor_products')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('creditor_id', creditorId)
    .order('name')

  if (error) {
    console.error('Error fetching creditor products:', error)
    return []
  }
  return data
}

export async function createCreditorProduct(creditorId, formData) {
  const featureOff = await featureOffError('creditors')
  if (featureOff) return { error: featureOff }
  const denied = await permissionError('creditors.create')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const name = (formData.get('name') || '').trim()
  const rateStr = formData.get('rate')
  if (!name) return { error: 'Product name is required' }
  const rate = parseFloat(rateStr)
  if (Number.isNaN(rate) || rate < 0) return { error: 'Enter a valid rate' }

  const { error } = await supabase
    .from('creditor_products')
    .insert([{ tenant_id: tenantId, creditor_id: creditorId, name, rate }])

  if (error) return { error: error.message }
  revalidatePath(`/dashboard/creditors/${creditorId}`)
  return { success: true }
}

export async function updateCreditorProduct(id, formData) {
  const featureOff = await featureOffError('creditors')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const denied = await permissionError('creditors.edit')
  if (denied) return { error: denied }

  const name = (formData.get('name') || '').trim()
  const rate = parseFloat(formData.get('rate'))
  if (!name) return { error: 'Product name is required' }
  if (Number.isNaN(rate) || rate < 0) return { error: 'Enter a valid rate' }

  const { data, error } = await supabase
    .from('creditor_products')
    .update({ name, rate, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .select('creditor_id')
    .single()

  if (error) return { error: error.message }
  if (data?.creditor_id) revalidatePath(`/dashboard/creditors/${data.creditor_id}`)
  return { success: true }
}

export async function deleteCreditorProduct(id) {
  const featureOff = await featureOffError('creditors')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const denied = await permissionError('creditors.delete')
  if (denied) return { error: denied }

  const { data, error } = await supabase
    .from('creditor_products')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .select('creditor_id')
    .single()

  if (error) return { error: error.message }
  if (data?.creditor_id) revalidatePath(`/dashboard/creditors/${data.creditor_id}`)
  return { success: true }
}
