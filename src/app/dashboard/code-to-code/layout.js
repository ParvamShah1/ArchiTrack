import { requireFeaturePage } from '@/lib/feature-guard'

// Blocked when the super admin switches this section off for the tenant.
export default async function FeatureLayout({ children }) {
  await requireFeaturePage('code_to_code')
  return children
}
