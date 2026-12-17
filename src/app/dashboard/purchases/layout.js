import { requireFeaturePage } from '@/lib/feature-guard'
import { requirePermissionPage } from '@/lib/permission-guard'

// Blocked when the super admin switches this section off for the tenant.
export default async function FeatureLayout({ children }) {
  await requireFeaturePage('purchases')
  await requirePermissionPage('purchases.view')
  return children
}
