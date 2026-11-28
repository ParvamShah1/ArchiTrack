import { redirect } from 'next/navigation'

// Purchase orders moved to Purchases → Purchase orders.
export default function OldPurchaseOrdersPage() {
  redirect('/dashboard/purchases/orders')
}
