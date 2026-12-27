'use client'

import { useRouter } from 'next/navigation'
import PeriodSelect from '../customers/period-select'

/** Period of the payments list, kept in the URL. */
export default function PaymentsPeriod({ value, options }) {
  const router = useRouter()
  return (
    <PeriodSelect
      id="payments-period"
      value={value}
      options={options}
      onChange={(v) => router.push(v === 'all' ? '/dashboard/payments' : `/dashboard/payments?filter=${v}`)}
      className="md:w-[260px]"
    />
  )
}
