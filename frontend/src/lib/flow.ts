/**
 * Einfaches Schichten-Layout für den Szenenablauf: Szenen ohne eingehende Verzweigung bilden
 * Spalte 0, jedes Ziel liegt eine Spalte rechts von seiner frühesten Quelle. Rückwärtskanten
 * (Schleifen) werden ignoriert, damit das Layout endet.
 */
export interface FlowNode {
  id: number
  targets: number[]
}

export function layoutFlow(nodes: FlowNode[]) {
  const ids = new Set(nodes.map((n) => n.id))
  const incoming = new Map<number, number>(nodes.map((n) => [n.id, 0]))
  for (const n of nodes) for (const t of n.targets) if (ids.has(t) && t !== n.id) incoming.set(t, (incoming.get(t) ?? 0) + 1)

  const col = new Map<number, number>()
  const order = nodes.map((n) => n.id) // Eingabereihenfolge (sort_order) als Tiebreaker
  const queue = order.filter((id) => incoming.get(id) === 0)
  if (queue.length === 0 && order.length) queue.push(order[0]) // nur Zyklen → beim ersten anfangen
  for (const id of queue) col.set(id, 0)

  const byId = new Map(nodes.map((n) => [n.id, n]))
  while (queue.length) {
    const id = queue.shift()!
    for (const t of byId.get(id)?.targets ?? []) {
      if (!ids.has(t) || col.has(t)) continue
      col.set(t, col.get(id)! + 1)
      queue.push(t)
    }
    // Unerreichte Knoten (in Zyklen ohne Einstieg) in Spalte 0 nachziehen
    if (queue.length === 0) {
      const rest = order.find((n) => !col.has(n))
      if (rest !== undefined) {
        col.set(rest, 0)
        queue.push(rest)
      }
    }
  }

  const columns: number[][] = []
  for (const id of order) {
    const c = col.get(id) ?? 0
    ;(columns[c] ??= []).push(id)
  }
  const positions = new Map<number, { col: number; row: number }>()
  columns.forEach((list, c) => list.forEach((id, r) => positions.set(id, { col: c, row: r })))
  return { positions, columns: columns.filter(Boolean) }
}
