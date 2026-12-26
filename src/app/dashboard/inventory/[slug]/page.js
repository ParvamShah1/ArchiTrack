import StockScreen from '../stock-screen'

export default async function ProductInventoryPage({ params, searchParams }) {
  const [{ slug }, query] = await Promise.all([params, searchParams])
  // ?company=<id>: opened from the stock search
  const company = query?.company
  return (
    <StockScreen
      slug={slug}
      initialCompanyId={typeof company === 'string' ? company : ''}
      openMove={query?.move === '1'}
    />
  )
}
