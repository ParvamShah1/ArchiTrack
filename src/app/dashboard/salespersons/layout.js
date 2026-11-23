import { requireFeaturePage } from '@/lib/feature-guard'

// Optional feature: only reachable when the owner switched it on in Settings.
export default async function FeatureLayout({ children }) {
  await requireFeaturePage('salespersons')
  return children
}
