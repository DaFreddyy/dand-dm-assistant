/**
 * Sicht und Fernkampf zwischen Stockwerken (Wunsch Fred, 0.50.0).
 *
 * Zwei benachbarte Ebenen liegen genau übereinander (gleiches Raster). Ein Stockwerk ist
 * `STOREY` Felder hoch (3 m), Augen und Körpermitte liegen ein Feld über dem eigenen Boden.
 * Eine Linie vom Auge zum Ziel auf der anderen Ebene durchstößt den Boden der oberen Ebene
 * deshalb genau auf halber Strecke – dort muss eine Öffnung liegen (Untergrund mit `opening`,
 * z. B. „Luftraum“ einer Galerie). Bis zur Öffnung gelten Wände und undurchsichtige Felder der
 * eigenen Ebene, danach die der anderen. So sieht man von der Galeriekante weit in die Halle,
 * aber nicht unter die eigene Galerie – und aus der Halle nur, wer nah an der Brüstung steht.
 * Ein Geländer auf der oberen Ebene zwischen Öffnung und Ziel gibt dem oberen Ziel halbe Deckung.
 * Nur benachbarte Ebenen; Licht und Dunkelsicht zählen hier nicht (Hinweis für den DM).
 */
import type { Layout } from '@/api/mapkit'
import { type Cell, type Size, squares, tokenDistance } from '@/lib/battle'
import { TERRAIN_BY_ID } from './catalog'
import type { CoverResult } from './rules'
import { opaqueCells, type Seg, SIGHT_WALLS, touches } from './vision'

/** Höhe eines Stockwerks in Feldern (3 m) */
export const STOREY = 2

/** Platz einer Figur: linke obere Ecke und Kantenlänge in Feldern */
export type Body = { col: number; row: number; size: number }

/** Felder mit Öffnung zum Stockwerk darunter */
export function openingCells(layout: Layout): Uint8Array {
  const { cols, rows } = layout
  const out = new Uint8Array(cols * rows)
  const palette = layout.data.palette ?? []
  const terrain = layout.data.terrain ?? []
  for (let i = 0; i < cols * rows; i++) if (TERRAIN_BY_ID.get(palette[terrain[i]] ?? '')?.opening) out[i] = 1
  return out
}

export function hasOpenings(layout: Layout | undefined | null): boolean {
  return !!layout && openingCells(layout).some((v) => v === 1)
}

type Ctx = {
  layout: Layout
  walls: Seg[]
  railings: Seg[]
  opaque: Uint8Array
  opening: Uint8Array
}

const cache = new WeakMap<Layout, Ctx>()
function ctx(layout: Layout): Ctx {
  let c = cache.get(layout)
  if (!c) {
    const all = layout.data.walls ?? []
    c = {
      layout,
      walls: all.filter((w) => SIGHT_WALLS.has(w.kind ?? 'wall')),
      railings: all.filter((w) => w.kind === 'railing'),
      opaque: opaqueCells(layout),
      opening: openingCells(layout),
    }
    cache.set(layout, c)
  }
  return c
}

const crosses = (walls: Seg[], ray: Seg) => {
  const minX = Math.min(ray.x1, ray.x2)
  const maxX = Math.max(ray.x1, ray.x2)
  const minY = Math.min(ray.y1, ray.y2)
  const maxY = Math.max(ray.y1, ray.y2)
  for (const w of walls) {
    if (Math.max(w.x1, w.x2) < minX || Math.min(w.x1, w.x2) > maxX || Math.max(w.y1, w.y2) < minY || Math.min(w.y1, w.y2) > maxY) continue
    if (touches(ray, w)) return true
  }
  return false
}

/** Freie Linie auf einer Ebene (Wände, undurchsichtige Felder); `skip` nimmt Start-/Zielfelder aus. */
function clear(c: Ctx, ray: Seg, skip: (col: number, row: number) => boolean): boolean {
  if (crosses(c.walls, ray)) return false
  const { cols, rows } = c.layout
  const steps = Math.ceil(Math.hypot(ray.x2 - ray.x1, ray.y2 - ray.y1) * 4)
  for (let i = 1; i < steps; i++) {
    const col = Math.floor(ray.x1 + ((ray.x2 - ray.x1) * i) / steps)
    const row = Math.floor(ray.y1 + ((ray.y2 - ray.y1) * i) / steps)
    if (skip(col, row)) continue
    if (col < 0 || row < 0 || col >= cols || row >= rows) return false
    if (c.opaque[row * cols + col]) return false
  }
  return true
}

const E = 0.05
const pointsOf = (b: Body): [number, number][] => [
  [b.col + b.size / 2, b.row + b.size / 2],
  [b.col + E, b.row + E],
  [b.col + b.size - E, b.row + E],
  [b.col + E, b.row + b.size - E],
  [b.col + b.size - E, b.row + b.size - E],
]
const inside = (b: Body, col: number, row: number) => col >= b.col && col < b.col + b.size && row >= b.row && row < b.row + b.size

/**
 * Blick von `viewer` (Ebene `fromLevel`) auf das Feld (`col`, `row`) der Ebene `toLevel`:
 * `visible` = mindestens eine Linie frei; `railing` = nur über ein Geländer der oberen Ebene
 * (zählt nur, wenn das Ziel oben steht).
 */
function look(from: Ctx, fromLevel: number, viewer: Body, to: Ctx, toLevel: number, col: number, row: number): { visible: boolean; railing: boolean } {
  const upper = fromLevel > toLevel ? from : to
  const { cols, rows } = upper.layout
  const cell: Body = { col, row, size: 1 }
  let railing = false
  for (const [ex, ey] of pointsOf(viewer))
    for (const [tx, ty] of pointsOf(cell)) {
      const px = (ex + tx) / 2
      const py = (ey + ty) / 2
      const pc = Math.floor(px)
      const pr = Math.floor(py)
      if (pc < 0 || pr < 0 || pc >= cols || pr >= rows || !upper.opening[pr * cols + pc]) continue
      const first = { x1: ex, y1: ey, x2: px, y2: py }
      const second = { x1: px, y1: py, x2: tx, y2: ty }
      if (!clear(from, first, (c, r) => inside(viewer, c, r) || (c === pc && r === pr))) continue
      if (!clear(to, second, (c, r) => (c === col && r === row) || (c === pc && r === pr))) continue
      // Geländer zwischen Öffnung und oberem Ziel: halbe Deckung, Linie zählt trotzdem
      if (toLevel > fromLevel && crosses(to.railings, second)) {
        railing = true
        continue
      }
      return { visible: true, railing: false }
    }
  return { visible: railing, railing }
}

/** Grobfilter: liegt in der Nähe der Strecken-Mitte überhaupt eine Öffnung? */
function nearOpening(upper: Ctx, viewer: Body, col: number, row: number): boolean {
  const { cols, rows } = upper.layout
  const mx = (viewer.col + viewer.size / 2 + col + 0.5) / 2
  const my = (viewer.row + viewer.size / 2 + row + 0.5) / 2
  const reach = Math.ceil(viewer.size / 4 + 1)
  for (let r = Math.floor(my) - reach; r <= Math.floor(my) + reach; r++)
    for (let c = Math.floor(mx) - reach; c <= Math.floor(mx) + reach; c++) if (c >= 0 && r >= 0 && c < cols && r < rows && upper.opening[r * cols + c]) return true
  return false
}

/** Felder (Index `row * cols + col`) der Ebene `to`, die die Betrachter von `from` aus durch Öffnungen sehen. */
export function visibleAcross(from: Layout, fromLevel: number, viewers: Body[], to: Layout, toLevel: number): Set<number> {
  const seen = new Set<number>()
  if (Math.abs(fromLevel - toLevel) !== 1) return seen
  const f = ctx(from)
  const t = ctx(to)
  const upper = fromLevel > toLevel ? f : t
  if (!upper.opening.some((v) => v === 1)) return seen
  for (let row = 0; row < to.rows; row++)
    for (let col = 0; col < to.cols; col++) {
      const i = row * to.cols + col
      if (t.opaque[i]) continue
      if (viewers.some((v) => nearOpening(upper, v, col, row) && look(f, fromLevel, v, t, toLevel, col, row).visible)) seen.add(i)
    }
  return seen
}

/** Sieht eine Figur eine andere auf dem Nachbarstockwerk – und mit welcher Deckung? */
export function lookAcross(from: Layout, fromLevel: number, viewer: Body, to: Layout, toLevel: number, target: Body): CoverResult {
  if (Math.abs(fromLevel - toLevel) !== 1) return { cover: 'total', source: 'anderes Stockwerk' }
  const f = ctx(from)
  const t = ctx(to)
  const upper = fromLevel > toLevel ? f : t
  let railing = false
  for (let row = target.row; row < target.row + target.size; row++)
    for (let col = target.col; col < target.col + target.size; col++) {
      if (!nearOpening(upper, viewer, col, row)) continue
      const res = look(f, fromLevel, viewer, t, toLevel, col, row)
      if (res.visible && !res.railing) return { cover: 'none', source: null }
      if (res.railing) railing = true
    }
  return railing ? { cover: 'half', source: 'Geländer' } : { cover: 'total', source: fromLevel > toLevel ? 'Boden' : 'Decke' }
}

/** Abstand in Feldern zwischen zwei Figuren auf (evtl.) verschiedenen Stockwerken: größere von waagerecht und senkrecht. */
export function levelDistance(a: Cell, sizeA: number, levelA: number, b: Cell, sizeB: number, levelB: number): number {
  return Math.max(tokenDistance(a, sizeA, b, sizeB), Math.abs(levelA - levelB) * STOREY)
}

/** Felder eines Teilnehmers, die für die Sicht über Stockwerke zählen */
export type AcrossCombatant = { id: number; kind: string; col: number | null; row: number | null; level?: number | null; size?: Size | null; hidden?: boolean | null }

/** Wen sehen die SC der gezeigten Ebene durch Öffnungen auf der Nachbarebene? (Ids, sortiert) */
export function playerAcrossIds(combat: { combatants: AcrossCombatant[] }, level: number, floors: Map<number, Layout>): number[] {
  const here = floors.get(level)
  if (!here) return []
  const body = (c: AcrossCombatant) => ({ col: c.col!, row: c.row!, size: squares(c.size) })
  const placed = (c: AcrossCombatant) => c.col !== null && c.row !== null && !c.hidden
  const pcs = combat.combatants.filter((c) => placed(c) && c.kind === 'pc' && (c.level ?? 0) === level)
  if (!pcs.length) return []
  const ids: number[] = []
  for (const other of [level + 1, level - 1]) {
    const there = floors.get(other)
    if (!there) continue
    for (const c of combat.combatants)
      if (placed(c) && (c.level ?? 0) === other && pcs.some((v) => lookAcross(here, level, body(v), there, other, body(c)).cover !== 'total')) ids.push(c.id)
  }
  return ids.sort((a, b) => a - b)
}

