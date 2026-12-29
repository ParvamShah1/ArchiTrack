import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { requirePermissionPage } from '@/lib/permission-guard'

// Paid module, and this member must be allowed to see it
export default async function AccountingLayout({ children }) {
  await requireModule(MODULES.ACCOUNTING)
  await requirePermissionPage('accounting.view')
  return children
}
