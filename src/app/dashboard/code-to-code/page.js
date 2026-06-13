import { getPanelsPage, getCodeOrders } from '@/app/actions/code-to-code'
import { getCreditors } from '@/app/actions/creditors'
import { getTenant } from '@/lib/tenant'
import CodeToCodeTabs from './code-to-code-tabs'

export default async function CodeToCodePage({ searchParams }) {
  const resolvedSearchParams = await searchParams
  const panelPage = parseInt(resolvedSearchParams?.panel_page, 10) || 1
  const panelQ = resolvedSearchParams?.panel_q || ''

  // allCreditors is needed for the creditor dropdown in the panel-add modal.
  const [allCreditors, panelsPage, tenant, orders] = await Promise.all([
    getCreditors(),
    getPanelsPage({ page: panelPage, search: panelQ }),
    getTenant(),
    getCodeOrders(),
  ])

  const showroomName = tenant?.business_name || tenant?.name || 'Business'

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-brand">Code to Code</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Manage panels and place orders</p>
      </div>
      <CodeToCodeTabs
        allCreditors={allCreditors}
        panelsPage={panelsPage}
        panelQ={panelQ}
        showroomName={showroomName}
        orders={orders}
      />
    </div>
  )
}
