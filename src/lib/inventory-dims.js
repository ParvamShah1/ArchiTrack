/**
 * Derive the grid axes (at most 2) for a set of inventory items.
 * Possible axes: measurement, thickness, grade.
 *
 * Axes come from product settings: a dimension only becomes a grid axis
 * when it has values configured there. Values that exist only on items are
 * NOT an axis by themselves — e.g. the 8×4 stored on MDF rows purely for
 * sqft rate calculation on challans must not reshape the grid.
 *
 * Axis values are ordered by product_config (user-entered order), then any
 * item-only values that aren't in config (e.g. legacy inventory after a
 * config edit) are appended.
 *
 * Used by both the on-screen inventory grid and the stock PDF export so the
 * two always agree on layout.
 */
export function getInventoryDims(items, { measurements, thicknesses, grades }) {
  function orderedValues(field, configOrder) {
    const inItems = new Set(items.filter(i => i[field]).map(i => i[field]))
    const ordered = (configOrder || []).filter(v => inItems.has(v))
    const extras = [...inItems].filter(v => !(configOrder || []).includes(v))
    return [...ordered, ...extras]
  }

  const dimDefs = [
    { field: 'measurement', label: 'Size', config: measurements },
    { field: 'grade', label: 'Grade', config: grades },
    { field: 'thickness', label: 'Thickness', config: thicknesses },
  ]

  let axes = dimDefs
    .filter(d => (d.config || []).length > 0)
    .map(d => ({ field: d.field, label: d.label, values: orderedValues(d.field, d.config) }))
    .filter(a => a.values.length > 0)

  // Legacy fallback: nothing configured at all → derive axes from the items
  // so old data stays visible.
  if (axes.length === 0) {
    axes = dimDefs
      .map(d => ({ field: d.field, label: d.label, values: orderedValues(d.field, d.config) }))
      .filter(a => a.values.length > 0)
  }

  // The table renders at most 2 axes; item keys must match the rendered
  // cells, so drop the least-informative axis (fewest distinct values) if
  // more are configured.
  while (axes.length > 2) {
    let minIdx = 0
    axes.forEach((a, i) => { if (a.values.length < axes[minIdx].values.length) minIdx = i })
    axes.splice(minIdx, 1)
  }

  return axes
}
