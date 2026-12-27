import CreditorScreen from '../creditor-screen'

export default async function CreditorDetailPage({ params, searchParams }) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  return <CreditorScreen id={id} searchParams={query} basePath={`/dashboard/creditors/${id}`} />
}
