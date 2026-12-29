import Link from 'next/link'
import { formatDate } from '@/lib/utils'

const rupees = (n) => `₹${Math.abs(Number(n)).toLocaleString('en-IN')}`
const STATUS = {
  Paid: 'text-green-600 dark:text-green-400',
  'Part paid': 'text-amber-600 dark:text-amber-400',
  Unpaid: 'text-red-600 dark:text-red-400',
}
const CARD = 'bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-6'

function Figure({ label, value, tone = '' }) {
  return (
    <div className="border border-neutral-200 dark:border-white/10 rounded-xl p-4 sm:p-6">
      <p className="text-sm font-medium text-neutral-600 dark:text-neutral-400 mb-1">{label}</p>
      <p className={`text-2xl sm:text-3xl font-bold tabular-nums ${tone}`}>{rupees(value)}</p>
    </div>
  )
}

/** The Accounting side of a customer's ledger: balance, tax invoices and receipts. */
export default function AccountingLedgerView({ ledger, filters, siteName }) {
  const { invoices, receipts, total_billed, total_paid, total_pending, opening_balance, period_start } = ledger
  return (
    <>
      <div className={`${CARD} mb-8`}>
        <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 mb-6">
          <h2 className="text-xl font-bold text-brand">Accounting balance</h2>
          {filters}
        </div>
        {opening_balance != null && (
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-4">
            {period_start ? `Carried forward from before ${formatDate(period_start)}` : 'Opening balance'}:{' '}
            <b>{rupees(opening_balance)}{opening_balance > 0 ? ' due' : opening_balance < 0 ? ' advance' : ''}</b>. It is included in the balance.
          </p>
        )}
        {siteName && (
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-4">
            Only invoices and receipts for {siteName}. An invoice covering several sites shows under All Sites.
          </p>
        )}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-6">
          <Figure label="Invoiced" value={total_billed} />
          <Figure label="Received" value={total_paid} tone="text-green-600 dark:text-green-400" />
          <Figure label={total_pending < 0 ? 'Advance' : 'Balance due'} value={total_pending}
            tone={total_pending < 0 ? 'text-blue-600 dark:text-blue-400' : 'text-orange-600 dark:text-orange-400'} />
        </div>
      </div>

      <div className={`${CARD} mb-8`}>
        <h2 className="text-xl font-bold text-brand mb-4">Tax invoices</h2>
        {invoices.length === 0 ? (
          <p className="text-neutral-600 dark:text-neutral-400 text-center py-6">No tax invoices here</p>
        ) : (
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {invoices.map(i => (
              <li key={i.id}>
                <Link href={`/dashboard/accounting/sales/${i.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-brand">
                  <span>
                    <span className="block font-mono font-semibold">{i.challan_number}</span>
                    <span className="block text-sm text-neutral-600 dark:text-neutral-400">{formatDate(i.date)}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-semibold tabular-nums">{rupees(i.total_amount)}</span>
                    <span className={`block text-sm ${STATUS[i.status]}`}>
                      {i.status}{i.status === 'Part paid' && `, ${rupees(i.due)} due`}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={CARD}>
        <h2 className="text-xl font-bold text-brand mb-4">Receipts</h2>
        {receipts.length === 0 ? (
          <p className="text-neutral-600 dark:text-neutral-400 text-center py-6">
            No receipts here. Use Record Payment, or move an earlier payment here from the Operations tab.
          </p>
        ) : (
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {receipts.map(r => (
              <li key={r.id}>
                <Link href={`/dashboard/accounting/receipts/${r.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-brand">
                  <span className="min-w-0">
                    <span className="block font-mono font-semibold">{r.receipt_number}</span>
                    <span className="block text-sm text-neutral-600 dark:text-neutral-400">{formatDate(r.payment_date)} · {r.payment_method}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-semibold tabular-nums text-green-600 dark:text-green-400">{rupees(r.amount)}</span>
                    <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                      {[...r.invoices.map(i => i.number), r.on_account > 0 && (r.invoices.length ? `${rupees(r.on_account)} on account` : 'On account')].filter(Boolean).join(', ')}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
