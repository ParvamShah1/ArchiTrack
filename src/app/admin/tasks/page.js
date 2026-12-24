import { listAdminTasks } from '@/app/actions/admin-tasks'
import TaskBoard from './task-board'

export const metadata = { title: 'Tasks · Admin' }

export default async function AdminTasksPage() {
  const result = await listAdminTasks()

  return <TaskBoard initialTasks={result.data || []} loadError={result.error || null} />
}
