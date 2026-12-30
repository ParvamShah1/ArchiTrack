import { getCreditorsPage } from '@/app/actions/creditors'
import CreditorsList from './creditors-list'
import { getCreditor } from '@/app/actions/creditors'
import { hasModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { can } from '@/lib/permission-guard'
import { todayLocal } from '@/lib/utils'

export default async function CreditorsPage({ searchParams }) {
  const resolvedSearchParams = await searchParams
  const page = parseInt(resolvedSearchParams?.page, 10) || 1
  const q = resolvedSearchParams?.q || ''

  // ?edit=<creditor>&purchase=<purchase>: sent here from "Make GST bill" to add
  // the supplier's GST details first, then back to the bill
  const { edit, purchase } = resolvedSearchParams || {}
  const [creditorsPage, accountingEnabled, showBalance, editFirst] = await Promise.all([
    getCreditorsPage({ page, search: q }),
    hasModule(MODULES.ACCOUNTING),
    can('accounting.ledger'),
    edit ? getCreditor(edit) : null,
  ])

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-brand">Creditors</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Suppliers you owe — manage their product price lists</p>
      </div>
      <CreditorsList
        creditors={creditorsPage.data}
        currentPage={creditorsPage.page}
        totalCount={creditorsPage.count}
        pageSize={creditorsPage.pageSize}
        hasSearch={!!q}
        accounting={accountingEnabled ? { showBalance, todayStr: todayLocal() } : null}
        editFirst={editFirst}
        billPurchaseId={editFirst && purchase ? purchase : null}
      />
    </div>
  )
}
