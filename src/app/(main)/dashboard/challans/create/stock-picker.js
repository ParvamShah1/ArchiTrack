'use client'

// Phone: "Pick from stock". Chips narrow the list to one product, company and
// size; the search box looks through everything, whatever the chips say.

import { useMemo } from 'react'
import PickList from './pick-list'

// A row of chips longer than this is a list, not a choice (laminate designs)
const MAX_CHIPS = 14
const TYPE_ORDER = ['Plywood', 'Board', 'MDF', 'Flexi']

const byNumber = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true })
const distinct = (rows, field) => [...new Set(rows.map(r => r[field]).filter(Boolean))]
const rank = (type) => (TYPE_ORDER.includes(type) ? TYPE_ORDER.indexOf(type) : TYPE_ORDER.length)

function ChipRow({ title, options, value, onPick, scroll = false }) {
  return (
    <section className="flex flex-col gap-2.5">
      {title && <h2 className="section-title">{title}</h2>}
      <div className={scroll ? 'chips-scroll' : 'chips'}>
        {options.map(o => (
          <button key={o.value} type="button" className="chip shrink-0" aria-pressed={o.value === value} onClick={() => onPick(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </section>
  )
}

/** `chosen` ({ type, company, measurement, grade }) lives in the form, so it is kept while an item is open. */
export default function StockPicker({ inventory, options, onPick, describe, chosen, onChoose }) {
  const stock = useMemo(() => {
    const byId = new Map(inventory.map(i => [i.id, i]))
    return options.filter(o => !o.searchOnly && byId.has(o.value)).map(o => ({ option: o, ...byId.get(o.value) }))
  }, [inventory, options])

  const pickOne = (list, wanted) => (list.includes(wanted) ? wanted : list[0])

  const types = distinct(stock, 'product_type').sort((a, b) => rank(a) - rank(b) || byNumber(a, b))
  const type = pickOne(types, chosen.type)
  let rows = stock.filter(r => r.product_type === type)

  const companies = [...new Map(rows.map(r => [r.company_id || '', r.company?.name?.trim() || 'No company'])).entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => byNumber(a.label, b.label))
  const company = pickOne(companies.map(c => c.value), chosen.company)
  rows = rows.filter(r => (r.company_id || '') === company)

  // Size, and grade where the product has one
  const dims = []
  for (const [field, title] of [['grade', 'Grade'], ['measurement', 'Size']]) {
    const values = distinct(rows, field).sort((a, b) => (field === 'measurement' ? byNumber(b, a) : byNumber(a, b)))
    if (values.length < 2 || values.length > MAX_CHIPS) continue
    const value = pickOne(values, chosen[field])
    dims.push({ field, title, value, options: values.map(v => ({ value: v, label: v })) })
    rows = rows.filter(r => r[field] === value)
  }

  const thicknesses = distinct(rows, 'thickness')
  const sorted = [...rows].sort((a, b) => byNumber(a.thickness || '', b.thickness || ''))
  const choose = (field) => (value) => onChoose({ type, company, ...chosen, [field]: value })

  return (
    <PickList
      options={options}
      browse={sorted.map(r => r.option)}
      onPick={onPick}
      describe={describe}
      placeholder="Search any item"
      withAdd
      listTitle={thicknesses.length > 1 ? 'Thickness' : 'Items'}
      filters={stock.length > 0 && (
        <>
          {types.length > 1 && (
            <ChipRow options={types.map(t => ({ value: t, label: t }))} value={type} onPick={choose('type')} scroll={types.length > 8} />
          )}
          <ChipRow title="Company" options={companies} value={company} onPick={choose('company')} scroll={companies.length > 8} />
          {dims.map(d => (
            <ChipRow key={d.field} title={d.title} options={d.options} value={d.value} onPick={choose(d.field)} />
          ))}
        </>
      )}
    />
  )
}
