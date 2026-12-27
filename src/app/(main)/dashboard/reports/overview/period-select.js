'use client'

import { useRouter } from 'next/navigation'

export const periodField = 'field h-[50px] max-md:h-[44px] px-3 rounded-xl text-base max-md:text-[14px] max-md:leading-[1.35]'

/** Phone: the period as a drop-down. options: [{ key, label, href }] */
export default function PeriodSelect({ value, options }) {
  const router = useRouter()
  return (
    <div className="md:hidden">
      <label htmlFor="period" className="field-label">Period</label>
      <select
        // Starts again from the period on screen once the page has changed
        key={value}
        id="period"
        defaultValue={value}
        onChange={(e) => router.push(options.find(o => o.key === e.target.value).href)}
        className={periodField}
      >
        {options.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
      </select>
    </div>
  )
}
