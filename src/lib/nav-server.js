// Server helper: the tabs and sections the signed-in member may open.
import { getTenant } from '@/lib/tenant'
import { getPermissions } from '@/lib/permission-guard'
import { visibleNav } from '@/lib/nav'

export async function getNav() {
  const [tenant, permissions] = await Promise.all([getTenant(), getPermissions()])
  return { tenant, permissions, tabs: visibleNav(tenant, permissions) }
}
