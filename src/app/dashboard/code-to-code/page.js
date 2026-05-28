import { getParties, getPartiesPage, getPanelsPage } from '@/app/actions/code-to-code'
import { getTenant } from '@/lib/tenant'
import CodeToCodeTabs from './code-to-code-tabs'

export default async function CodeToCodePage({ searchParams }) {
  const resolvedSearchParams = await searchParams
  const panelPage = parseInt(resolvedSearchParams?.panel_page, 10) || 1
  const panelQ = resolvedSearchParams?.panel_q || ''
  const partyPage = parseInt(resolvedSearchParams?.party_page, 10) || 1
  const partyQ = resolvedSearchParams?.party_q || ''

  // allParties is the full list — still needed for the party dropdown in the panel-add modal.
  const [allParties, partiesPage, panelsPage, tenant] = await Promise.all([
    getParties(),
    getPartiesPage({ page: partyPage, search: partyQ }),
    getPanelsPage({ page: panelPage, search: panelQ }),
    getTenant(),
  ])

  const showroomName = tenant?.business_name || tenant?.name || 'Business'

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-brand">Code to Code</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Manage panels, parties, and place orders</p>
      </div>
      <CodeToCodeTabs
        allParties={allParties}
        partiesPage={partiesPage}
        panelsPage={panelsPage}
        partyQ={partyQ}
        panelQ={panelQ}
        showroomName={showroomName}
      />
    </div>
  )
}
