// Site laminate entries grouped by room — one order for the site page and the
// Share / PDF selection list, so both read the same way:
//   rooms in the order they were first added to the site,
//   entries inside a room in the order they were added.
// Room names that differ only in case/spaces ("Kitchen", "kitchen ") are one
// room, shown with the spelling used first. Plain module (server + client).

const roomKey = (room) => String(room ?? '').trim().replace(/\s+/g, ' ').toLowerCase()

function byAdded(a, b) {
  const ta = a.created_at ? Date.parse(a.created_at) : 0
  const tb = b.created_at ? Date.parse(b.created_at) : 0
  if (ta !== tb) return ta - tb
  return String(a.id).localeCompare(String(b.id))
}

/** [{ room, entries }] — see the order above. Entries without a room go last as "Other". */
export function groupLaminatesByRoom(entries) {
  const groups = new Map()
  let other = null
  for (const e of [...(entries || [])].sort(byAdded)) {
    const k = roomKey(e.room)
    if (!k) {
      (other ||= { room: 'Other', entries: [] }).entries.push(e)
      continue
    }
    if (!groups.has(k)) groups.set(k, { room: String(e.room).trim().replace(/\s+/g, ' '), entries: [] })
    groups.get(k).entries.push(e)
  }
  const list = [...groups.values()]
  if (other) list.push(other)
  return list
}

/** The entries flattened in that same order. */
export function orderLaminates(entries) {
  return groupLaminatesByRoom(entries).flatMap(g => g.entries)
}
