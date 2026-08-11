import { getProductConfigs } from '@/app/actions/product-config'
import { getProductTypes } from '@/app/actions/product-types'
import { getUserRole } from '@/app/actions/auth'
import { getTenant } from '@/lib/tenant'
import { getBankAccounts } from '@/app/actions/bank-accounts'
import { getAccountingProducts } from '@/app/actions/accounting-products'
import { hasModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { redirect } from 'next/navigation'
import ProductConfigEditor from './product-config-editor'
import ProductTypesEditor from './product-types-editor'
import BusinessInfoDisplay from './business-info-display'
import BrandColorEditor from './brand-color-editor'
import ReceiptHeaderToggles from './receipt-header-toggles'
import ReceiptNotes from './receipt-notes'
import FeatureToggles from './feature-toggles'
import BankAccountsEditor from './bank-accounts-editor'
import AccountingProductsEditor from './accounting-products-editor'

export default async function SettingsPage() {
  const role = await getUserRole()

  if (role !== 'owner') {
    redirect('/dashboard')
  }

  const [configs, tenant, productTypes, accountingEnabled] = await Promise.all([
    getProductConfigs(),
    getTenant(),
    getProductTypes(),
    hasModule(MODULES.ACCOUNTING),
  ])
  // Bank accounts are part of the paid accounting module
  const [bankAccounts, accountingProducts] = accountingEnabled
    ? await Promise.all([getBankAccounts(), getAccountingProducts()])
    : [[], []]

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-brand">Settings</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Manage your business configuration</p>
      </div>

      {/* Business Info */}
      <BusinessInfoDisplay tenant={tenant} />

      {/* Brand Color */}
      <div className="mt-8">
        <BrandColorEditor initialColor={tenant?.brand_color} initialTextColor={tenant?.brand_text_color} />
      </div>

      {/* Receipt Header Toggles */}
      <div className="mt-8">
        <ReceiptHeaderToggles tenant={tenant} />
      </div>

      {/* Document Notes */}
      <div className="mt-8">
        <ReceiptNotes tenant={tenant} />
      </div>

      {/* Accounting module only */}
      {accountingEnabled && (
        <>
          <div className="mt-8">
            <AccountingProductsEditor products={accountingProducts} />
          </div>
          <div className="mt-8">
            <BankAccountsEditor accounts={bankAccounts} />
          </div>
        </>
      )}

      {/* Optional Features */}
      <div className="mt-8">
        <FeatureToggles tenant={tenant} />
      </div>

      {/* Product Types */}
      <div className="mt-8">
        <ProductTypesEditor productTypes={productTypes} />
      </div>

      {/* Product Configuration */}
      <div className="mt-8">
        <h2 className="text-xl font-bold mb-4">Product Configuration</h2>
        <p className="text-neutral-600 dark:text-neutral-400 text-sm mb-6">
          Customize measurements, thicknesses, and grades for each product type.
          New companies created will use these values to auto-generate inventory.
        </p>

        <div className="space-y-6">
          {configs.map((config) => (
            <ProductConfigEditor key={config.id} config={config} />
          ))}
        </div>
      </div>
    </div>
  )
}
