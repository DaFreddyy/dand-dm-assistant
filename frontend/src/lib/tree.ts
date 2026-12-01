import type { Location } from '@/api/world'

/** Orte als eingerückte Liste in Baumreihenfolge. */
export function treeOrder(locations: Location[]): { loc: Location; depth: number }[] {
  const children = new Map<number | null, Location[]>()
  const ids = new Set(locations.map((l) => l.id))
  for (const l of locations) {
    // Elternort im Papierkorb → auf oberster Ebene zeigen
    const parent = l.parent_id != null && ids.has(l.parent_id) ? l.parent_id : null
    children.set(parent, [...(children.get(parent) ?? []), l])
  }
  const out: { loc: Location; depth: number }[] = []
  const walk = (parent: number | null, depth: number, seen: Set<number>) => {
    for (const l of children.get(parent) ?? []) {
      if (seen.has(l.id)) continue
      seen.add(l.id)
      out.push({ loc: l, depth })
      walk(l.id, depth + 1, seen)
    }
  }
  walk(null, 0, new Set())
  return out
}
