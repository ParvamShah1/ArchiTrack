// Plain explanation of how "pending payment" per salesperson is worked out,
// shown under the pending sections on the Salespersons pages.
export default function PendingNote() {
  return (
    <details className="text-[15px] max-md:text-[13px] muted">
      <summary className="flex items-center min-h-[44px] cursor-pointer select-none font-semibold underline underline-offset-[3px]">How is this worked out?</summary>
      <ul className="mt-1 mb-2 space-y-1.5 list-disc pl-5">
        <li>Payments are recorded against the customer, not against a particular challan. So each customer&apos;s payments are counted against their <b>oldest challans first</b>.</li>
        <li>Whatever is still unpaid is shown under the <b>salesperson on that challan</b>. If the challan has no salesperson, the <b>customer&apos;s salesperson</b> is used. If neither is set, it shows as <b>Not assigned</b>.</li>
        <li>A challan shared by two salespersons gives each of them half.</li>
        <li>Goods returns are deducted from the challan they were returned against.</li>
        <li>This is as of today, so the date filter above doesn&apos;t change it. The total matches the pending balances on the customer ledgers.</li>
      </ul>
    </details>
  )
}
