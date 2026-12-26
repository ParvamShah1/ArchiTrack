import { redirect } from 'next/navigation'
import { getPermissions } from '@/lib/permission-guard'
import CreditorScreen from '../../creditor-screen'

export default async function CreditorPaymentsPage({ params, searchParams }) {
  const [{ id }, query, perms] = await Promise.all([params, searchParams, getPermissions()])

  // The ledger is owner-only unless the owner gave this member access
  if (!perms['creditors.ledger']) redirect('/dashboard/creditors')

  return <CreditorScreen id={id} searchParams={query} basePath={`/dashboard/creditors/${id}/payments`} />
}
