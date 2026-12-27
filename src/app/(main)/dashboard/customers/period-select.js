// "Period" over a dropdown, as on Payments, the customer ledger and Sites.
export default function PeriodSelect({ id, value, onChange, options, className = '' }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="field-label">Period</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="field h-[50px] max-md:h-[44px] px-3 rounded-xl text-base max-md:text-[14px] max-md:leading-[1.35]">
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  )
}
