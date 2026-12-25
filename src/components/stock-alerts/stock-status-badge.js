// "Out of stock" (red) / "Low stock" (brown) as a coloured bold word. Server- and client-safe.
export default function StockStatusBadge({ status }) {
  if (status === 'out') return <span className="status-bad text-[15px] whitespace-nowrap">Out of stock</span>
  if (status === 'low') return <span className="status-warn text-[15px] whitespace-nowrap">Low stock</span>
  return null
}
