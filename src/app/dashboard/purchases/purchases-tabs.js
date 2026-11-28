import Link from 'next/link'

// Purchases → "Purchase orders | Purchase bills" (only with the wholesale
// Purchase orders feature on, for owners/managers).
export default function PurchasesTabs({ active }) {
  const tabs = [
    { key: 'orders', label: 'Purchase orders', href: '/dashboard/purchases/orders' },
    { key: 'bills', label: 'Purchase bills', href: '/dashboard/purchases' },
  ]
  return (
    <div className="inline-flex p-1 mb-6 rounded-xl bg-neutral-100 dark:bg-white/5">
      {tabs.map(t => (
        <Link
          key={t.key}
          href={t.href}
          className={`inline-flex items-center px-4 min-h-[40px] rounded-lg text-sm font-medium transition-colors ${
            active === t.key ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-sm' : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  )
}
