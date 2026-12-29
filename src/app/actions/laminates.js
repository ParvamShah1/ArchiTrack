'use server'

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getTenantId } from '@/lib/tenant'
import { featureOffError } from '@/lib/feature-guard'
import { revalidatePath } from 'next/cache'
import { permissionError } from '@/lib/permission-guard'
import { randomUUID } from 'crypto'
import { parseRateNumber } from '@/lib/laminate-rate'

// Rate is typed freely ("120/sqft"): keep the text as typed, plus its number
// part in the numeric `rate` column for older app builds.
function rateFields(formData) {
  const text = String(formData.get('rate') ?? '').trim().slice(0, 60)
  return { rate: parseRateNumber(text), rate_text: text || null }
}

// Discount as typed ("10%"). Sent only when there is one to save or to clear, so
// entries without a discount never depend on the column.
function discountFields(formData, existing = null) {
  if (!formData.has('discount')) return {}
  const text = String(formData.get('discount') ?? '').trim().slice(0, 40)
  return text || existing?.discount ? { discount: text || null } : {}
}

const PHOTO_BUCKET = 'laminate-photos'

// Upload laminate photos (already compressed client-side) and return their
// storage paths. Uses the service client — tenant scoping is enforced by the
// {tenantId}/{siteId}/ path prefix set here, never by the caller.
// On any failure the already-uploaded files are removed (all-or-nothing).
async function uploadPhotos(tenantId, siteId, photoFiles) {
  const service = createServiceClient()
  const paths = []
  for (const photoFile of photoFiles) {
    const path = `${tenantId}/${siteId}/${randomUUID()}.jpg`
    const { error } = await service.storage
      .from(PHOTO_BUCKET)
      .upload(path, photoFile, { contentType: photoFile.type || 'image/jpeg' })
    if (error) {
      await removePhotos(paths)
      return { error: error.message }
    }
    paths.push(path)
  }
  return { paths }
}

// Photo files present in a form submission (skips empty placeholders)
function photoFilesFrom(formData) {
  return formData.getAll('photos').filter(f => f && typeof f === 'object' && f.size > 0)
}

async function removePhotos(paths) {
  const valid = (paths || []).filter(Boolean)
  if (valid.length === 0) return
  const service = createServiceClient()
  // Best-effort: a failed storage cleanup must not fail the DB operation
  const { error } = await service.storage.from(PHOTO_BUCKET).remove(valid)
  if (error) console.error('Error removing laminate photos:', error)
}

// Get all laminate entries for a site
export async function getLaminatesBySite(siteId) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { data, error } = await supabase
    .from('laminate_entries')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('site_id', siteId)
    .order('date', { ascending: false })

  if (error) {
    console.error('Error fetching laminates:', error)
    return []
  }

  return data
}

// Create laminate entry
export async function createLaminate(siteId, formData) {
  const featureOff = await featureOffError('sites')
  if (featureOff) return { error: featureOff }
  const denied = await permissionError('sites.create')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  // Optional photos (each compressed client-side to ~150-300KB)
  let photoPaths = []
  const photos = photoFilesFrom(formData)
  if (photos.length > 0) {
    const upload = await uploadPhotos(tenantId, siteId, photos)
    if (upload.error) return { error: `Photo upload failed: ${upload.error}` }
    photoPaths = upload.paths
  }

  const laminateData = {
    tenant_id: tenantId,
    site_id: siteId,
    room: formData.get('room'),
    model_name: formData.get('model_name'),
    description: formData.get('description'),
    notes: formData.get('notes') || null,
    date: formData.get('date'),
    ...rateFields(formData),
    ...discountFields(formData),
    photo_paths: photoPaths.length > 0 ? photoPaths : null,
    photo_path: photoPaths[0] || null,
  }

  const { error } = await supabase
    .from('laminate_entries')
    .insert([laminateData])

  if (error) {
    // Don't leave orphaned files behind if the row failed to insert
    await removePhotos(photoPaths)
    return { error: error.message }
  }

  revalidatePath(`/dashboard/sites/${siteId}`)
  return { success: true }
}

// Update laminate entry
export async function updateLaminate(id, siteId, formData) {
  const featureOff = await featureOffError('sites')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()

  const denied = await permissionError('sites.edit')
  if (denied) return { error: denied }

  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  // Current photos (to clean up removed ones) and discount
  const { data: existing } = await supabase
    .from('laminate_entries')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('id', id)
    .single()
  const oldPaths = existing?.photo_paths || (existing?.photo_path ? [existing.photo_path] : [])

  const laminateData = {
    room: formData.get('room'),
    model_name: formData.get('model_name'),
    description: formData.get('description'),
    notes: formData.get('notes') || null,
    date: formData.get('date'),
    ...rateFields(formData),
    ...discountFields(formData, existing),
  }

  // keep_photo_paths: existing photos the user kept (JSON array). Absent →
  // photos untouched (older clients / callers without photo UI).
  const keepRaw = formData.get('keep_photo_paths')
  let toDelete = []
  let newPaths = []
  if (keepRaw !== null) {
    let keep = []
    try { keep = JSON.parse(keepRaw) || [] } catch { keep = [] }
    // Only paths that actually belong to this entry can be kept
    keep = keep.filter(p => oldPaths.includes(p))
    toDelete = oldPaths.filter(p => !keep.includes(p))

    const photos = photoFilesFrom(formData)
    if (photos.length > 0) {
      const upload = await uploadPhotos(tenantId, siteId, photos)
      if (upload.error) return { error: `Photo upload failed: ${upload.error}` }
      newPaths = upload.paths
    }

    const finalPaths = [...keep, ...newPaths]
    laminateData.photo_paths = finalPaths.length > 0 ? finalPaths : null
    laminateData.photo_path = finalPaths[0] || null
  }

  const { error } = await supabase
    .from('laminate_entries')
    .update(laminateData)
    .eq('tenant_id', tenantId)
    .eq('id', id)

  if (error) {
    await removePhotos(newPaths)
    return { error: error.message }
  }

  // Reclaim storage for photos the user removed
  await removePhotos(toDelete)

  revalidatePath(`/dashboard/sites/${siteId}`)
  return { success: true }
}

// Delete laminate entry
export async function deleteLaminate(id, siteId) {
  const featureOff = await featureOffError('sites')
  if (featureOff) return { error: featureOff }
  const supabase = await createClient()

  const denied = await permissionError('sites.delete')
  if (denied) return { error: denied }

  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { data: existing } = await supabase
    .from('laminate_entries')
    .select('photo_path, photo_paths')
    .eq('tenant_id', tenantId)
    .eq('id', id)
    .single()

  const { error } = await supabase
    .from('laminate_entries')
    .delete()
    .eq('tenant_id', tenantId)
    .eq('id', id)

  if (error) {
    return { error: error.message }
  }

  // Reclaim storage (all photos)
  await removePhotos(existing?.photo_paths || [existing?.photo_path])

  revalidatePath(`/dashboard/sites/${siteId}`)
  return { success: true }
}
