// Plain explanation of how "pending payment" per salesperson is worked out,
// shown under the pending sections on the Salespersons pages.
export default function PendingNote() {
  return (
    <details className="px-5 py-3 border-t border-neutral-200 dark:border-white/5 text-xs text-neutral-500">
      <summary className="cursor-pointer select-none font-medium text-neutral-600 dark:text-neutral-400">How is this worked out?</summary>
      <ul className="mt-2 space-y-1 list-disc pl-4">
        <li>Payments are recorded against the customer, not against a particular challan. So each customer&apos;s payments are counted against their <b>oldest challans first</b>.</li>
        <li>Whatever is still unpaid is shown under the <b>salesperson on that challan</b>. If the challan has no salesperson, the <b>customer&apos;s salesperson</b> is used. If neither is set, it shows as <b>Not assigned</b>.</li>
        <li>A challan shared by two salespersons gives each of them half.</li>
        <li>Goods returns are deducted from the challan they were returned against.</li>
        <li>This is as of today, so the date filter above doesn&apos;t change it. The total matches the pending balances on the customer ledgers.</li>
      </ul>
    </details>
  )
}
