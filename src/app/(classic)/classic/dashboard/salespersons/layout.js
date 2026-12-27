import { requireFeaturePage } from '@/lib/feature-guard'
import { requirePermissionPage } from '@/lib/permission-guard'

// Optional feature: only reachable when the owner switched it on in Settings.
export default async function FeatureLayout({ children }) {
  await requireFeaturePage('salespersons')
  await requirePermissionPage('salespersons.view')
  return children
}
