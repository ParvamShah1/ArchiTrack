import { getPanelsPage, getCodeOrders } from '@/app/actions/code-to-code'
import { getCreditors } from '@/app/actions/creditors'
import { getPanelCategories } from '@/app/actions/panel-categories'
import { getTenant } from '@/lib/tenant'
import { getUserRole } from '@/app/actions/auth'
import CodeToCodeTabs from './code-to-code-tabs'

export default async function CodeToCodePage({ searchParams }) {
  const resolvedSearchParams = await searchParams
  const panelPage = parseInt(resolvedSearchParams?.panel_page, 10) || 1
  const view = ['order', 'history'].includes(resolvedSearchParams?.view) ? resolvedSearchParams.view : 'panels'
  const panelQ = resolvedSearchParams?.panel_q || ''
  const category = typeof resolvedSearchParams?.category === 'string' ? resolvedSearchParams.category : ''

  // allCreditors is needed for the creditor dropdown in the panel-add modal.
  const [allCreditors, panelsPage, tenant, orders, panelCategories, role] = await Promise.all([
    getCreditors(),
    getPanelsPage({ page: panelPage, search: panelQ, category }),
    getTenant(),
    getCodeOrders(),
    getPanelCategories(),
    getUserRole(),
  ])

  const showroomName = tenant?.business_name || tenant?.name || 'Business'

  return (
    <CodeToCodeTabs
      startImport={resolvedSearchParams?.import === '1'}
      view={view}
      allCreditors={allCreditors}
      panelCategories={panelCategories}
      panelsPage={panelsPage}
      panelQ={panelQ}
      category={category}
      showroomName={showroomName}
      orders={orders}
      canEditCategories={role === 'owner'}
    />
  )
}
