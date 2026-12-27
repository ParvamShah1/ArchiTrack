// "Period" over a dropdown, as on Payments, the customer ledger and Sites.
export default function PeriodSelect({ id, value, onChange, options, className = '' }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="field-label">Period</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="field h-[50px] px-3 rounded-xl text-base">
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  )
}
