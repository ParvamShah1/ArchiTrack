// "Out of stock" (red) / "Low stock" (amber) pill. Server- and client-safe.
export default function StockStatusBadge({ status }) {
  if (status === 'out') {
    return (
      <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400">
        Out of stock
      </span>
    )
  }
  if (status === 'low') {
    return (
      <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400">
        Low stock
      </span>
    )
  }
  return null
}
