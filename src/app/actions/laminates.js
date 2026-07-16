'use server'

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { getUserRole } from './auth'
import { randomUUID } from 'crypto'

const PHOTO_BUCKET = 'laminate-photos'

// Upload a laminate photo (already compressed client-side) and return its
// storage path. Uses the service client — tenant scoping is enforced by the
// {tenantId}/{siteId}/ path prefix set here, never by the caller.
async function uploadPhoto(tenantId, siteId, photoFile) {
  const service = createServiceClient()
  const path = `${tenantId}/${siteId}/${randomUUID()}.jpg`
  const { error } = await service.storage
    .from(PHOTO_BUCKET)
    .upload(path, photoFile, { contentType: photoFile.type || 'image/jpeg' })
  if (error) return { error: error.message }
  return { path }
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
  const supabase = await createClient()
  const tenantId = await getTenantId()

  // Optional photo (compressed client-side to ~150-300KB)
  let photoPath = null
  const photo = formData.get('photo')
  if (photo && typeof photo === 'object' && photo.size > 0) {
    const upload = await uploadPhoto(tenantId, siteId, photo)
    if (upload.error) return { error: `Photo upload failed: ${upload.error}` }
    photoPath = upload.path
  }

  const laminateData = {
    tenant_id: tenantId,
    site_id: siteId,
    room: formData.get('room'),
    model_name: formData.get('model_name'),
    description: formData.get('description'),
    notes: formData.get('notes') || null,
    date: formData.get('date'),
    rate: parseFloat(formData.get('rate')) || null,
    photo_path: photoPath,
  }

  const { error } = await supabase
    .from('laminate_entries')
    .insert([laminateData])

  if (error) {
    // Don't leave an orphaned file behind if the row failed to insert
    await removePhotos([photoPath])
    return { error: error.message }
  }

  revalidatePath(`/dashboard/sites/${siteId}`)
  return { success: true }
}

// Update laminate entry
export async function updateLaminate(id, siteId, formData) {
  const supabase = await createClient()

  const role = await getUserRole()
  if (role === 'viewer') return { error: 'Viewers cannot edit existing records' }

  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  // Current photo (to clean up when replaced or removed)
  const { data: existing } = await supabase
    .from('laminate_entries')
    .select('photo_path')
    .eq('tenant_id', tenantId)
    .eq('id', id)
    .single()
  const oldPath = existing?.photo_path || null

  const laminateData = {
    room: formData.get('room'),
    model_name: formData.get('model_name'),
    description: formData.get('description'),
    notes: formData.get('notes') || null,
    date: formData.get('date'),
    rate: parseFloat(formData.get('rate')) || null,
  }

  const removePhoto = formData.get('remove_photo') === 'true'
  const photo = formData.get('photo')
  let newPath = null
  if (photo && typeof photo === 'object' && photo.size > 0) {
    const upload = await uploadPhoto(tenantId, siteId, photo)
    if (upload.error) return { error: `Photo upload failed: ${upload.error}` }
    newPath = upload.path
    laminateData.photo_path = newPath
  } else if (removePhoto) {
    laminateData.photo_path = null
  }

  const { error } = await supabase
    .from('laminate_entries')
    .update(laminateData)
    .eq('tenant_id', tenantId)
    .eq('id', id)

  if (error) {
    await removePhotos([newPath])
    return { error: error.message }
  }

  // Reclaim storage for the replaced/removed photo
  if (oldPath && (newPath || removePhoto)) {
    await removePhotos([oldPath])
  }

  revalidatePath(`/dashboard/sites/${siteId}`)
  return { success: true }
}

// Delete laminate entry
export async function deleteLaminate(id, siteId) {
  const supabase = await createClient()

  const role = await getUserRole()
  if (role !== 'owner') return { error: 'Only owners can delete laminate entries' }

  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const { data: existing } = await supabase
    .from('laminate_entries')
    .select('photo_path')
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

  // Reclaim storage
  await removePhotos([existing?.photo_path])

  revalidatePath(`/dashboard/sites/${siteId}`)
  return { success: true }
}
