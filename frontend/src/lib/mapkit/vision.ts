/**
 * Sichtlinien auf gebauten Karten (Kartenbau Phase D): Welche Felder sehen die SC?
 *
 * Vom Auge (Mitte der Figur) gehen Strahlen zur Mitte und zu den vier (leicht nach innen
 * gerückten) Ecken jedes Feldes; ein Feld ist sichtbar, wenn mindestens ein Strahl frei ist.
 * Sicht blockieren: Wände, geschlossene/verschlossene/Geheimtüren, Vorhänge (offene Türen, Fenster
 * und Fallgitter nicht), Gelände wie massiver Fels und Gegenstände mit `blocksSight` (Bäume,
 * große Felsen, Säulen, Zelte). Blockierende Felder selbst sind sichtbar – man sieht die Wand.
 * Licht und Dunkelsicht berücksichtigt die App nicht; optional begrenzt `range` die Sichtweite.
 */
import type { Layout } from '@/api/mapkit'
import { OBJECT_BY_ID, TERRAIN_BY_ID } from './catalog'

const SIGHT_WALLS = new Set(['wall', 'door', 'door_locked', 'secret_door', 'curtain'])

type Seg = { x1: number; y1: number; x2: number; y2: number }
export type Viewer = { col: number; row: number; size: number }

/** Schneiden oder berühren sich zwei Strecken? (Berühren zählt – Strahlen schlüpfen nicht durch Wandecken.) */
function touches(a: Seg, b: Seg): boolean {
  const d = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
  const d1 = d(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1)
  const d2 = d(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2)
  const d3 = d(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1)
  const d4 = d(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2)
  if (d1 === 0 && d2 === 0) return false // auf derselben Linie (Strahl entlang der Wand)
  return d1 * d2 <= 0 && d3 * d4 <= 0
}

/** Felder, die Sicht blockieren (Gelände oder Gegenstand), als Index-Menge */
export function opaqueCells(layout: Layout): Uint8Array {
  const { cols, rows } = layout
  const out = new Uint8Array(cols * rows)
  const palette = layout.data.palette ?? []
  const terrain = layout.data.terrain ?? []
  for (let i = 0; i < cols * rows; i++) if (TERRAIN_BY_ID.get(palette[terrain[i]] ?? '')?.blocksSight) out[i] = 1
  for (const o of layout.data.objects ?? []) {
    if (!OBJECT_BY_ID.get(o.type)?.blocksSight) continue
    for (let r = Math.floor(o.row); r < Math.ceil(o.row + (o.h ?? 1)); r++)
      for (let c = Math.floor(o.col); c < Math.ceil(o.col + (o.w ?? 1)); c++) if (c >= 0 && r >= 0 && c < cols && r < rows) out[r * cols + c] = 1
  }
  return out
}

/**
 * Sichtbare Felder (Index `row * cols + col`) für alle Betrachter zusammen.
 * `range` in Feldern (Kante zu Kante gemessen wie Bewegung); Standard: unbegrenzt.
 */
export function visibleCells(layout: Layout, viewers: Viewer[], range = Infinity): Set<number> {
  const { cols, rows } = layout
  const walls: Seg[] = (layout.data.walls ?? []).filter((w) => SIGHT_WALLS.has(w.kind ?? 'wall'))
  const opaque = opaqueCells(layout)
  const seen = new Set<number>()
  const e = 0.05
  for (const v of viewers) {
    const ex = v.col + v.size / 2
    const ey = v.row + v.size / 2
    const own = (c: number, r: number) => c >= v.col && c < v.col + v.size && r >= v.row && r < v.row + v.size
    // Wände nur in der Nähe des Strahls prüfen: grob nach Begrenzungsrechteck vorfiltern
    const clear = (tx: number, ty: number, tc: number, tr: number) => {
      const minX = Math.min(ex, tx)
      const maxX = Math.max(ex, tx)
      const minY = Math.min(ey, ty)
      const maxY = Math.max(ey, ty)
      const ray = { x1: ex, y1: ey, x2: tx, y2: ty }
      for (const w of walls) {
        if (Math.max(w.x1, w.x2) < minX || Math.min(w.x1, w.x2) > maxX || Math.max(w.y1, w.y2) < minY || Math.min(w.y1, w.y2) > maxY) continue
        if (touches(ray, w)) return false
      }
      // undurchsichtige Felder entlang des Strahls (Start und Ziel ausgenommen)
      const len = Math.hypot(tx - ex, ty - ey)
      const steps = Math.ceil(len * 4)
      for (let i = 1; i < steps; i++) {
        const x = ex + ((tx - ex) * i) / steps
        const y = ey + ((ty - ey) * i) / steps
        const c = Math.floor(x)
        const r = Math.floor(y)
        if ((c === tc && r === tr) || own(c, r)) continue
        if (c >= 0 && r >= 0 && c < cols && r < rows && opaque[r * cols + c]) return false
      }
      return true
    }
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c
        if (seen.has(i)) continue
        if (own(c, r)) {
          seen.add(i)
          continue
        }
        const gap = Math.max(Math.max(0, v.col - c, c - (v.col + v.size - 1)), Math.max(0, v.row - r, r - (v.row + v.size - 1)))
        if (gap > range) continue
        const points: [number, number][] = [
          [c + 0.5, r + 0.5],
          [c + e, r + e],
          [c + 1 - e, r + e],
          [c + e, r + 1 - e],
          [c + 1 - e, r + 1 - e],
        ]
        if (points.some(([x, y]) => clear(x, y, c, r))) seen.add(i)
      }
  }
  return seen
}

/** Ist ein Feld schon aufgedeckt (aufgedeckte Rechtecke der Karte, normiert 0–1)? */
export function cellRevealed(reveals: { x1: number; y1: number; x2: number; y2: number }[], cols: number, rows: number, c: number, r: number): boolean {
  const x = (c + 0.5) / cols
  const y = (r + 0.5) / rows
  return reveals.some((v) => v.x1 <= x && x <= v.x2 && v.y1 <= y && y <= v.y2)
}
