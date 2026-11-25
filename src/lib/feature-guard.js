// Server-side enforcement of the per-tenant feature switches (lib/features.js).
// Not a 'use server' file: these are helpers for pages, layouts and actions,
// not actions themselves.

import { redirect } from 'next/navigation'
import { getTenant } from '@/lib/tenant'
import { FEATURES, OPTIONAL_FEATURES, isFeatureEnabled } from '@/lib/features'

const labelOf = (key) => [...FEATURES, ...OPTIONAL_FEATURES].find(f => f.key === key)?.label || key

/**
 * For server actions: returns an error message if the feature is switched off
 * for the current tenant, otherwise null.
 *   const off = await featureOffError('challans'); if (off) return { error: off }
 */
export async function featureOffError(key) {
  const tenant = await getTenant()
  if (tenant && !isFeatureEnabled(tenant, key)) {
    return `${labelOf(key)} is not enabled for your business. Contact ArchiTrack support to turn it on.`
  }
  return null
}

/** For section layouts: sends the user back to the dashboard if the feature is off. */
export async function requireFeaturePage(key) {
  const tenant = await getTenant()
  if (tenant && !isFeatureEnabled(tenant, key)) redirect('/dashboard')
}
