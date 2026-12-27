import { isFeatureEnabled } from '@/lib/features'

// Who sees the Sales report and Panel demand: the Overview page (computer),
// their own phone screens and the Reports hub all ask here.
export const salesReportOn = (tenant, permissions) =>
  !!permissions['dashboard.view'] && !!permissions['customers.ledger'] && isFeatureEnabled(tenant, 'challans')

export const panelDemandOn = (tenant, permissions) =>
  !!permissions['dashboard.view'] && !!permissions['code_to_code.view'] && isFeatureEnabled(tenant, 'code_to_code')
