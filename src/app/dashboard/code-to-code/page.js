import { getParties, getPanels } from '@/app/actions/code-to-code'
import { getTenant } from '@/lib/tenant'
import CodeToCodeTabs from './code-to-code-tabs'

export default async function CodeToCodePage() {
  const [parties, panels, tenant] = await Promise.all([getParties(), getPanels(), getTenant()])

  const showroomName = tenant?.business_name || tenant?.name || 'Business'

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-brand">Code to Code</h1>
        <p className="text-neutral-600 mt-1">Manage panels, parties, and place orders</p>
      </div>
      <CodeToCodeTabs parties={parties} panels={panels} showroomName={showroomName} />
    </div>
  )
}
