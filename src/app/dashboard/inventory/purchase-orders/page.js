import { redirect } from 'next/navigation'

// Purchase orders moved to Purchases → Purchase orders (keeps the tab).
export default async function OldPurchaseOrdersPage({ searchParams }) {
  const { tab } = await searchParams
  redirect(['drafts', 'sent', 'done'].includes(tab) ? `/dashboard/purchases/orders?tab=${tab}` : '/dashboard/purchases/orders')
}
