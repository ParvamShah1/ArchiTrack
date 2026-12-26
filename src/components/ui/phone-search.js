'use client'

import { SearchButton as RoundSearchButton } from '@/components/ui/hub'
import { useCan } from '@/components/permissions-context'

// The shared round search button, for phone headers. Search covers customers
// and challans, so it shows when the member may see either.
export default function PhoneSearch() {
  const can = useCan()
  if (!can('challans.view') && !can('customers.view')) return null
  return <span className="contents md:hidden"><RoundSearchButton /></span>
}
