import { getPanelsPage, getCodeOrders } from '@/app/actions/code-to-code'
import { getCreditors } from '@/app/actions/creditors'
import { getPanelCategories } from '@/app/actions/panel-categories'
import { getTenant } from '@/lib/tenant'
import ScreenHeader from '@/components/ui/screen-header'
import CodeToCodeTabs from './code-to-code-tabs'

export default async function CodeToCodePage({ searchParams }) {
  const resolvedSearchParams = await searchParams
  const panelPage = parseInt(resolvedSearchParams?.panel_page, 10) || 1
  const panelQ = resolvedSearchParams?.panel_q || ''

  // allCreditors is needed for the creditor dropdown in the panel-add modal.
  const [allCreditors, panelsPage, tenant, orders, panelCategories] = await Promise.all([
    getCreditors(),
    getPanelsPage({ page: panelPage, search: panelQ }),
    getTenant(),
    getCodeOrders(),
    getPanelCategories(),
  ])

  const showroomName = tenant?.business_name || tenant?.name || 'Business'

  return (
    <div>
      <ScreenHeader title="Code to Code" sub="Your panel numbers matched to company design codes" />
      <CodeToCodeTabs
        allCreditors={allCreditors}
        panelCategories={panelCategories}
        panelsPage={panelsPage}
        panelQ={panelQ}
        showroomName={showroomName}
        orders={orders}
      />
    </div>
  )
}
