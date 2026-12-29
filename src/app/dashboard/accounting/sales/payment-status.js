const TONE = {
  Paid: 'text-green-600 dark:text-green-400',
  'Part paid': 'text-amber-600 dark:text-amber-400',
  Unpaid: 'text-red-600 dark:text-red-400',
}

/** Paid, Part paid (with what is due) or Unpaid. Nothing for cancelled invoices. */
export default function PaymentStatus({ payment }) {
  if (!payment) return null
  return (
    <span className={`block text-xs font-medium ${TONE[payment.status]}`}>
      {payment.status}{payment.status === 'Part paid' && `, ₹${payment.due.toLocaleString('en-IN')} due`}
    </span>
  )
}
