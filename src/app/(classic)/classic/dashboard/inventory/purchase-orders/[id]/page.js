import { redirect } from 'next/navigation'

// Purchase orders moved to Purchases → Purchase orders.
export default async function OldPurchaseOrderPage({ params }) {
  const { id } = await params
  redirect(`/dashboard/purchases/orders/${id}`)
}
