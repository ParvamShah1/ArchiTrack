import { Suspense } from 'react'
import { getProductConfigs } from '@/app/actions/product-config'
import { getProductTypes } from '@/app/actions/product-types'
import { getUserRole } from '@/app/actions/auth'
import { getTenant } from '@/lib/tenant'
import { getBankAccounts } from '@/app/actions/bank-accounts'
import { getAccountingProducts } from '@/app/actions/accounting-products'
import { hasModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { isFeatureEnabled } from '@/lib/features'
import { getLetterheads } from '@/app/actions/letterheads'
import { getPanelCategories } from '@/app/actions/panel-categories'
import { getWarehouses } from '@/app/actions/warehouses'
import { getTeamMembers } from '@/app/actions/team'
import { redirect } from 'next/navigation'
import ProductConfigEditor from './product-config-editor'
import ProductTypesEditor from './product-types-editor'
import BusinessInfoDisplay from './business-info-display'
import BrandColorEditor from './brand-color-editor'
import ReceiptHeaderToggles from './receipt-header-toggles'
import SalespersonPrintToggle from './salesperson-print-toggle'
import ReceiptNotes from './receipt-notes'
import FeatureToggles from './feature-toggles'
import BankAccountsEditor from './bank-accounts-editor'
import AccountingProductsEditor from './accounting-products-editor'
import LetterheadsEditor from './letterheads-editor'
import PanelCategoriesEditor from './panel-categories-editor'
import WarehousesEditor from './warehouses-editor'
import TeamEditor from './team-editor'
import GstSettings from './gst-settings'
import SalespersonsEditor from './salespersons-editor'
import SalespersonMatcher from './salesperson-matcher'
import { getSalespersons, getOldSpellings } from '@/app/actions/salespersons'
import SettingsShell from './settings-shell'

export default async function SettingsPage() {
  const role = await getUserRole()

  if (role !== 'owner') {
    redirect('/dashboard')
  }

  const [configs, tenant, productTypes, letterheads, panelCategories, warehouses, team, accountingEnabled] = await Promise.all([
    getProductConfigs(),
    getTenant(),
    getProductTypes(),
    getLetterheads(),
    getPanelCategories(),
    getWarehouses(),
    getTeamMembers(),
    hasModule(MODULES.ACCOUNTING),
  ])
  // Bank accounts are part of the paid accounting module
  const [bankAccounts, accountingProducts] = accountingEnabled
    ? await Promise.all([getBankAccounts(), getAccountingProducts()])
    : [[], []]

  // Optional Salespersons feature (owner switches it on under Optional features)
  const salespersonsOn = isFeatureEnabled(tenant, 'salespersons')
  const [salespersons, oldSpellings] = salespersonsOn
    ? await Promise.all([getSalespersons(), getOldSpellings()])
    : [[], { data: [] }]

  // Each category's sections, rendered on the server and handed to the
  // client shell, which shows the one picked in the URL (?tab=).
  const sections = {
    business: (
      <>
        <BusinessInfoDisplay tenant={tenant} />
        <GstSettings tenant={tenant} />
      </>
    ),
    appearance: <BrandColorEditor initialColor={tenant?.brand_color} initialTextColor={tenant?.brand_text_color} />,
    // Inventory and Warehouses hidden when the super admin switched Inventory off
    inventory: !isFeatureEnabled(tenant, 'inventory') ? null : (
      <>
        <ProductTypesEditor productTypes={productTypes} />
        {configs.map((config) => (
          <ProductConfigEditor key={config.id} config={config} />
        ))}
      </>
    ),
    warehouses: isFeatureEnabled(tenant, 'inventory') ? <WarehousesEditor warehouses={warehouses} /> : null,
    team: <TeamEditor members={team.data} loadError={team.error || null} tenant={{ disabled_features: tenant?.disabled_features || [], enabled_features: tenant?.enabled_features || [], modules: accountingEnabled ? [MODULES.ACCOUNTING] : [] }} />,
    documents: (
      <>
        <ReceiptHeaderToggles tenant={tenant} />
        <SalespersonPrintToggle tenant={tenant} />
        <ReceiptNotes tenant={tenant} />
        <LetterheadsEditor letterheads={letterheads} tenant={tenant} />
        <FeatureToggles tenant={tenant} />
      </>
    ),
    salespersons: salespersonsOn ? (
      <>
        <SalespersonsEditor salespersons={salespersons} />
        <SalespersonMatcher
          spellings={oldSpellings.data || []}
          salespersons={salespersons}
          loadError={oldSpellings.error || null}
        />
      </>
    ) : null,
    // Paid accounting module only
    accounting: accountingEnabled ? (
      <>
        <AccountingProductsEditor products={accountingProducts} />
        <BankAccountsEditor accounts={bankAccounts} />
      </>
    ) : null,
    // Hidden when the super admin switched Code to Code off for this business
    code: isFeatureEnabled(tenant, 'code_to_code')
      ? <PanelCategoriesEditor categories={panelCategories} />
      : null,
  }

  return (
    <div>
      <Suspense fallback={null}>
        <SettingsShell sections={sections} />
      </Suspense>
    </div>
  )
}
