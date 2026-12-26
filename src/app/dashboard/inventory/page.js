import StockScreen from './stock-screen'

export default async function InventoryPage({ searchParams }) {
  const params = await searchParams
  return <StockScreen openMove={params?.move === '1'} />
}
