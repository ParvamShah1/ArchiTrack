import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { getPermissions } from '@/lib/permission-guard'
import Link from 'next/link'
import {
  FileText, ShoppingBag, ArrowDownCircle, ArrowUpCircle,
  FileMinus, FilePlus, Truck, Scale,
} from 'lucide-react'

// Every accounting route MUST call requireModule() — hiding the nav link is
// presentation, this is the actual gate.
export default async function AccountingPage() {
  await requireModule(MODULES.ACCOUNTING)

  const perms = await getPermissions()
  const sections = [
    { href: '/dashboard/accounting/sales', label: 'Sales', icon: FileText, desc: 'GST tax invoices' },
    { href: '/dashboard/accounting/purchase', label: 'Purchase', icon: ShoppingBag, desc: 'GST bills from suppliers' },
    { href: '/dashboard/accounting/receipts', label: 'Receipts', icon: ArrowDownCircle, desc: 'Money received from customers', permission: 'accounting.ledger' },
    { href: '/dashboard/accounting/balances', label: 'Balances', icon: Scale, desc: 'What customers owe you and what you owe suppliers', permission: 'accounting.ledger' },
    { href: '/dashboard/accounting/payments', label: 'Payments', icon: ArrowUpCircle, desc: 'Money paid to suppliers', permission: 'accounting.ledger' },
    { href: '/dashboard/accounting/credit-notes', label: 'Credit Notes', icon: FileMinus, desc: 'Goods returned and discounts on invoices' },
    { href: '/dashboard/accounting/debit-notes', label: 'Debit Notes', icon: FilePlus, desc: 'Goods sent back and discounts on GST bills' },
    { href: '/dashboard/accounting/eway-bills', label: 'E-Way Bills', icon: Truck, desc: 'Consignment e-way bills' },
  ]

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Accounting</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">
          GST documents and official records for your business
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {sections.filter(s => !s.permission || perms[s.permission]).map(s => {
          const Icon = s.icon
          return (
            <Link
              key={s.href}
              href={s.href}
              className="group bg-white dark:bg-[#1a1a1d] border-2 border-neutral-200 dark:border-white/5 rounded-2xl p-5 hover:border-brand hover:shadow-lg dark:hover:bg-white/[0.04] hover:-translate-y-0.5 transition-all duration-200"
            >
              <div className="w-11 h-11 rounded-xl bg-brand/10 text-brand border border-brand/20 flex items-center justify-center mb-3">
                <Icon size={20} />
              </div>
              <h3 className="font-semibold text-neutral-900 dark:text-neutral-100">{s.label}</h3>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-0.5">{s.desc}</p>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
