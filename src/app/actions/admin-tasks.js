'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { isSuperAdmin } from '@/app/actions/admin'

// Super-admin task list (Admin → Tasks). The table has RLS on with no
// policies, so every read and write goes through the service client, and only
// after the super-admin check below.

const STATUSES = ['todo', 'in_progress', 'done']
const FIELDS = 'id, number, title, description, status, created_by, created_at, updated_at, completed_at'

async function adminEmail() {
  if (!(await isSuperAdmin())) return null
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user?.email || null
}

export async function listAdminTasks() {
  if (!(await isSuperAdmin())) return { error: 'Unauthorized' }
  const service = createServiceClient()
  const { data, error } = await service
    .from('admin_tasks')
    .select(FIELDS)
    .order('created_at', { ascending: false })
  if (error) return { error: error.message }
  return { success: true, data }
}

export async function createAdminTask({ title, description, status } = {}) {
  const email = await adminEmail()
  if (!email) return { error: 'Unauthorized' }

  const cleanTitle = (title || '').trim()
  if (!cleanTitle) return { error: 'Give the task a title' }
  const cleanStatus = STATUSES.includes(status) ? status : 'todo'

  const service = createServiceClient()
  const { data, error } = await service
    .from('admin_tasks')
    .insert({
      title: cleanTitle,
      description: (description || '').trim() || null,
      status: cleanStatus,
      created_by: email,
      completed_at: cleanStatus === 'done' ? new Date().toISOString() : null,
    })
    .select(FIELDS)
    .single()
  if (error) return { error: error.message }

  revalidatePath('/admin/tasks')
  return { success: true, data }
}

export async function updateAdminTask(id, patch = {}) {
  if (!(await isSuperAdmin())) return { error: 'Unauthorized' }
  if (!id) return { error: 'Task not found' }

  const update = { updated_at: new Date().toISOString() }
  if ('title' in patch) {
    const cleanTitle = (patch.title || '').trim()
    if (!cleanTitle) return { error: 'Give the task a title' }
    update.title = cleanTitle
  }
  if ('description' in patch) {
    update.description = (patch.description || '').trim() || null
  }
  if ('status' in patch) {
    if (!STATUSES.includes(patch.status)) return { error: 'Unknown status' }
    update.status = patch.status
    update.completed_at = patch.status === 'done' ? new Date().toISOString() : null
  }

  const service = createServiceClient()
  const { data, error } = await service
    .from('admin_tasks')
    .update(update)
    .eq('id', id)
    .select(FIELDS)
    .maybeSingle()
  if (error) return { error: error.message }
  if (!data) return { error: 'Task not found' }

  revalidatePath('/admin/tasks')
  return { success: true, data }
}

export async function deleteAdminTask(id) {
  if (!(await isSuperAdmin())) return { error: 'Unauthorized' }
  if (!id) return { error: 'Task not found' }

  const service = createServiceClient()
  const { error } = await service.from('admin_tasks').delete().eq('id', id)
  if (error) return { error: error.message }

  revalidatePath('/admin/tasks')
  return { success: true }
}
