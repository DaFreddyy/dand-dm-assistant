/**
 * Stockwerke: Namen der Ebenen und der Umriss für ein neues Stockwerk darüber oder darunter
 * (Außenwände, Treppen an derselben Stelle). Ebene 0 = Erdgeschoss, +1 … oben, −1 … unten.
 */
import type { Layout, LayoutData, LayoutObject } from '@/api/mapkit'
import type { WallKind } from './catalog'
import { mergeWalls, unitKey, wallMap } from './edit'

export function levelLabel(level: number): string {
  if (level === 0) return 'EG'
  return level > 0 ? `OG ${level}` : `UG ${-level}`
}

export function levelName(level: number): string {
  if (level === 0) return 'Erdgeschoss'
  return level > 0 ? `${level}. Obergeschoss` : level === -1 ? 'Keller' : `${-level}. Untergeschoss`
}

/** Felder innerhalb von Wänden: vom Kartenrand aus nicht erreichbar, ohne eine Wand/Tür zu kreuzen. */
export function indoorCells(layout: Layout): Uint8Array {
  const { cols, rows } = layout
  const walls = wallMap(layout.data.walls ?? [])
  const outside = new Uint8Array(cols * rows)
  const stack: number[] = []
  for (let c = 0; c < cols; c++) stack.push(c, (rows - 1) * cols + c)
  for (let r = 0; r < rows; r++) stack.push(r * cols, r * cols + cols - 1)
  const blocked = (c: number, r: number, dc: number, dr: number) => {
    const k =
      dc === 1
        ? unitKey({ x1: c + 1, y1: r, x2: c + 1, y2: r + 1 })
        : dc === -1
          ? unitKey({ x1: c, y1: r, x2: c, y2: r + 1 })
          : dr === 1
            ? unitKey({ x1: c, y1: r + 1, x2: c + 1, y2: r + 1 })
            : unitKey({ x1: c, y1: r, x2: c + 1, y2: r })
    return walls.has(k)
  }
  // Randfelder ohne eigene Außenwand sind draußen
  while (stack.length) {
    const i = stack.pop()!
    if (outside[i]) continue
    outside[i] = 1
    const c = i % cols
    const r = (i - c) / cols
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nc = c + dc
      const nr = r + dr
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue
      if (!outside[nr * cols + nc] && !blocked(c, r, dc, dr)) stack.push(nr * cols + nc)
    }
  }
  const inside = new Uint8Array(cols * rows)
  let any = false
  for (let i = 0; i < inside.length; i++) {
    const id = layout.data.palette?.[layout.data.terrain?.[i] ?? -1]
    inside[i] = !outside[i] && !!id && id !== 'rock_wall' ? 1 : 0
    if (inside[i]) any = true
  }
  // Karte ohne geschlossene Räume: alles mit Boden zählt (z. B. Turmruine ohne Wände)
  if (!any) for (let i = 0; i < inside.length; i++) inside[i] = (layout.data.terrain?.[i] ?? -1) >= 0 ? 1 : 0
  return inside
}

const CONNECT_UP: Record<string, string> = { stairs_up: 'stairs_down', ladder: 'ladder' }
const CONNECT_DOWN: Record<string, string> = { stairs_down: 'stairs_up', trapdoor: 'ladder', ladder: 'ladder' }

/**
 * Umriss für ein neues Stockwerk: darüber Holzboden über allen Innenräumen, Wände übernommen
 * (Außentüren werden Wand); darunter Fels mit Kellerboden unter dem Gebäude und Außenwänden.
 * Treppen/Leitern erscheinen an derselben Stelle als Gegenstück.
 */
export function floorOutline(layout: Layout, direction: 'up' | 'down'): LayoutData {
  const { cols, rows } = layout
  const inside = indoorCells(layout)
  const floor = direction === 'up' ? 'wood_planks' : 'stone_floor'
  const palette = direction === 'up' ? [floor] : [floor, 'rock_wall']
  const terrain = Array.from(inside, (v) => (v ? 0 : direction === 'up' ? -1 : 1))
  const walls = new Map<string, WallKind>()
  // Felder links/rechts bzw. oberhalb/unterhalb einer Kante: drinnen?
  const edgeInside = (k: string) => {
    const [x1, y1, x2] = k.split(',').map(Number)
    const cells = x1 === x2 ? [[x1 - 1, y1], [x1, y1]] : [[x1, y1 - 1], [x1, y1]]
    return cells.map(([c, r]) => c >= 0 && r >= 0 && c < cols && r < rows && !!inside[r * cols + c])
  }
  for (const [k, kind] of wallMap(layout.data.walls ?? [])) {
    const [a, b] = edgeInside(k)
    if (!a && !b) continue
    const exterior = a !== b
    if (direction === 'down') {
      if (exterior) walls.set(k, 'wall')
    } else walls.set(k, exterior ? (kind === 'window' ? 'window' : 'wall') : kind === 'secret_door' ? 'wall' : kind)
  }
  const map = direction === 'up' ? CONNECT_UP : CONNECT_DOWN
  const objects: LayoutObject[] = []
  for (const o of layout.data.objects ?? []) {
    const twin = map[o.type]
    if (twin) objects.push({ id: `f${objects.length}`, type: twin, col: o.col, row: o.row, w: o.w, h: o.h, rot: o.rot ?? 0, hidden: false, label: null })
  }
  return {
    version: 1,
    palette,
    terrain,
    walls: mergeWalls(walls),
    objects,
    labels: [],
    ambient: direction === 'down' ? 'dark' : (layout.data.ambient ?? 'bright'),
  }
}

/** Gegenstände, über die man die Ebene wechselt, und wohin */
const EXIT_OBJECTS: Record<string, { up: boolean; down: boolean; label: string }> = {
  stairs_up: { up: true, down: false, label: 'Treppe' },
  stairs_down: { up: false, down: true, label: 'Treppe' },
  ladder: { up: true, down: true, label: 'Leiter' },
  trapdoor: { up: false, down: true, label: 'Falltür' },
}

export type LevelExits = { up: boolean; down: boolean; via: string[] }

/**
 * Übergänge zu anderen Ebenen für eine Figur (Feld `col,row`, `size` Felder): Treppe, Leiter oder
 * Falltür auf oder direkt neben der Figur, oder eine Geheimtür an ihrem Rand (führt hoch und runter,
 * etwa in einen verborgenen Schacht). Ohne Übergang kein Ebenenwechsel.
 */
export function levelExits(layout: Layout, col: number, row: number, size = 1): LevelExits {
  const out: LevelExits = { up: false, down: false, via: [] }
  const add = (label: string, up: boolean, down: boolean) => {
    out.up ||= up
    out.down ||= down
    if (!out.via.includes(label)) out.via.push(label)
  }
  // Fläche der Figur plus ein Feld Rand
  const c1 = col - 1
  const r1 = row - 1
  const c2 = col + size
  const r2 = row + size
  for (const o of layout.data.objects ?? []) {
    const e = EXIT_OBJECTS[o.type]
    if (!e) continue
    const oc2 = o.col + (o.w ?? 1) - 1
    const or2 = o.row + (o.h ?? 1) - 1
    if (o.col <= c2 && oc2 >= c1 && o.row <= r2 && or2 >= r1) add(e.label, e.up, e.down)
  }
  // Geheimtür an einer Kante der Figur (außen herum)
  const walls = wallMap(layout.data.walls ?? [])
  const edges: string[] = []
  for (let i = 0; i < size; i++) {
    edges.push(unitKey({ x1: col + i, y1: row, x2: col + i + 1, y2: row }))
    edges.push(unitKey({ x1: col + i, y1: row + size, x2: col + i + 1, y2: row + size }))
    edges.push(unitKey({ x1: col, y1: row + i, x2: col, y2: row + i + 1 }))
    edges.push(unitKey({ x1: col + size, y1: row + i, x2: col + size, y2: row + i + 1 }))
  }
  if (edges.some((k) => walls.get(k) === 'secret_door')) add('Geheimtür', true, true)
  return out
}

/** Übergänge Richtung Nachbarebene und welche Gegenstücke dort an derselben Stelle passen */
const LINKS: Record<'up' | 'down', Record<string, string[]>> = {
  up: { stairs_up: ['stairs_down'], ladder: ['ladder', 'trapdoor'] },
  down: { stairs_down: ['stairs_up'], trapdoor: ['ladder'], ladder: ['ladder'] },
}

export type FloorLink = {
  /** mindestens ein vollständiger Übergang (mit Gegenstück) oder eine Geheimtür */
  ok: boolean
  /** Übergänge dieser Ebene ohne Gegenstück auf der Nachbarebene */
  missing: { type: string; col: number; row: number; twin: string }[]
}

/** Verbindung einer Ebene zur Nachbarebene darüber (`up`) bzw. darunter (`down`). */
export function floorLink(layout: Layout, neighbor: Layout | null | undefined, direction: 'up' | 'down'): FloorLink {
  const rules = LINKS[direction]
  const missing: FloorLink['missing'] = []
  let ok = (layout.data.walls ?? []).some((w) => w.kind === 'secret_door')
  for (const o of layout.data.objects ?? []) {
    const twins = rules[o.type]
    if (!twins) continue
    const found = neighbor?.data.objects?.some((x) => twins.includes(x.type) && x.col <= o.col && o.col < x.col + (x.w ?? 1) && x.row <= o.row && o.row < x.row + (x.h ?? 1))
    if (found) ok = true
    else missing.push({ type: o.type, col: o.col, row: o.row, twin: twins[0] })
  }
  return { ok, missing }
}

/** Hat die Ebene überhaupt einen Übergang in diese Richtung (vor dem Anlegen der neuen Ebene)? */
export function hasExitTowards(layout: Layout, direction: 'up' | 'down'): boolean {
  return (layout.data.objects ?? []).some((o) => o.type in LINKS[direction]) || (layout.data.walls ?? []).some((w) => w.kind === 'secret_door')
}
