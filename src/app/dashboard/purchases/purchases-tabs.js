import Link from 'next/link'

// Purchases → "Purchase orders | Purchase bills" (only with the wholesale
// Purchase orders feature on, for owners/managers).
export default function PurchasesTabs({ active }) {
  const tabs = [
    { key: 'orders', label: 'Purchase orders', href: '/dashboard/purchases/orders' },
    { key: 'bills', label: 'Purchase bills', href: '/dashboard/purchases' },
  ]
  return (
    <nav className="chips mb-4" aria-label="Purchases">
      {tabs.map(t => (
        <Link key={t.key} href={t.href} className="chip" aria-current={active === t.key ? 'page' : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
  )
}
