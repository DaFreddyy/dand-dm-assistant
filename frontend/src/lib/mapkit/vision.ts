/**
 * Sichtlinien auf gebauten Karten (Kartenbau Phase D): Welche Felder sehen die SC?
 *
 * Vom Auge (Mitte der Figur) gehen Strahlen zur Mitte und zu den vier (leicht nach innen
 * gerückten) Ecken jedes Feldes; ein Feld ist sichtbar, wenn mindestens ein Strahl frei ist.
 * Sicht blockieren: Wände, geschlossene/verschlossene/Geheimtüren, Vorhänge (offene Türen, Fenster
 * und Fallgitter nicht), Gelände wie massiver Fels und Gegenstände mit `blocksSight` (Bäume,
 * große Felsen, Säulen, Zelte). Blockierende Felder selbst sind sichtbar – man sieht die Wand.
 * Optional begrenzt `range` die Sichtweite. Mit `light` (siehe `lightLevels`) sieht ein Betrachter
 * dunkle Felder nur in Reichweite seiner Dunkelsicht (Regeln 2024: hell, dämmrig, dunkel).
 */
import type { Layout } from '@/api/mapkit'
import { OBJECT_BY_ID, TERRAIN_BY_ID } from './catalog'

export const SIGHT_WALLS = new Set(['wall', 'door', 'door_locked', 'secret_door', 'curtain'])

export type Seg = { x1: number; y1: number; x2: number; y2: number }
export type Viewer = {
  col: number
  row: number
  size: number
  /** Dunkelsicht in Feldern (Kante zu Kante); 0/fehlt = keine */
  darkvision?: number
}

/** Schneiden oder berühren sich zwei Strecken? (Berühren zählt – Strahlen schlüpfen nicht durch Wandecken.) */
export function touches(a: Seg, b: Seg): boolean {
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
export function visibleCells(layout: Layout, viewers: Viewer[], range = Infinity, light?: Uint8Array): Set<number> {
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
        // im Dunkeln nur mit Dunkelsicht
        if (light && !light[i] && gap > (v.darkvision ?? 0)) continue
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

/** Raster einer Bildkarte mit Layout (Feldgröße und Versatz in Bildpixeln, Bildgröße) */
export type ImageFrame = { size: number; offsetX: number; offsetY: number; width: number; height: number }

/** Feldkoordinate → Anteil an der Karte (0–1); wie `map_layout.frac` im Backend */
export function cellFrac(cols: number, rows: number, c: number, r: number, frame?: ImageFrame | null): { x: number; y: number } {
  if (frame) return { x: (frame.offsetX + c * frame.size) / frame.width, y: (frame.offsetY + r * frame.size) / frame.height }
  return { x: c / cols, y: r / rows }
}

/** Ist ein Feld schon aufgedeckt (aufgedeckte Rechtecke der Karte, normiert 0–1)? */
export function cellRevealed(reveals: { x1: number; y1: number; x2: number; y2: number }[], cols: number, rows: number, c: number, r: number, frame?: ImageFrame | null): boolean {
  const { x, y } = cellFrac(cols, rows, c + 0.5, r + 0.5, frame)
  return reveals.some((v) => v.x1 <= x && x <= v.x2 && v.y1 <= y && y <= v.y2)
}

// ------------------------------------------------------------------ Wirkungsbereiche an Wänden

/** Wände, durch die keine Wirkung dringt (auch Fenster/Glas; Fallgitter und Vorhänge nicht) */
const EFFECT_WALLS = new Set(['wall', 'door', 'door_locked', 'secret_door', 'window'])

/**
 * Wirkungslinie (Regeln 2024): Ein Feld ist vom Ursprung eines Bereichs (`ox`, `oy` in Feldern)
 * erreichbar, wenn eine gerade Linie zu seiner Mitte oder einer Ecke frei ist – nicht durch Wände,
 * geschlossene Türen oder Fenster und nicht durch massives Gelände (z. B. Fels). Liegt der Ursprung
 * genau auf einer Wand, zählt diese Wand nicht.
 */
export function effectReach(layout: Layout, ox: number, oy: number): (col: number, row: number) => boolean {
  const { cols, rows } = layout
  const onWall = (w: Seg) => {
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1)
    const cross = Math.abs((w.x2 - w.x1) * (oy - w.y1) - (w.y2 - w.y1) * (ox - w.x1))
    const within = (ox - w.x1) * (ox - w.x2) <= 1e-9 && (oy - w.y1) * (oy - w.y2) <= 1e-9
    return cross / Math.max(len, 1e-9) < 1e-6 && within
  }
  const walls: Seg[] = (layout.data.walls ?? []).filter((w) => EFFECT_WALLS.has(w.kind ?? 'wall') && !onWall(w))
  const palette = layout.data.palette ?? []
  const terrain = layout.data.terrain ?? []
  const solid = new Uint8Array(cols * rows)
  for (let i = 0; i < cols * rows; i++) {
    const t = TERRAIN_BY_ID.get(palette[terrain[i]] ?? '')
    if (t?.blocksMove && t.blocksSight) solid[i] = 1
  }
  const originCell = { c: Math.floor(ox), r: Math.floor(oy) }
  const cache = new Map<number, boolean>()
  const clear = (tx: number, ty: number, tc: number, tr: number) => {
    const ray = { x1: ox, y1: oy, x2: tx, y2: ty }
    const minX = Math.min(ox, tx)
    const maxX = Math.max(ox, tx)
    const minY = Math.min(oy, ty)
    const maxY = Math.max(oy, ty)
    for (const w of walls) {
      if (Math.max(w.x1, w.x2) < minX || Math.min(w.x1, w.x2) > maxX || Math.max(w.y1, w.y2) < minY || Math.min(w.y1, w.y2) > maxY) continue
      if (touches(ray, w)) return false
    }
    const steps = Math.ceil(Math.hypot(tx - ox, ty - oy) * 4)
    for (let i = 1; i < steps; i++) {
      const c = Math.floor(ox + ((tx - ox) * i) / steps)
      const r = Math.floor(oy + ((ty - oy) * i) / steps)
      if ((c === tc && r === tr) || (c === originCell.c && r === originCell.r)) continue
      if (c >= 0 && r >= 0 && c < cols && r < rows && solid[r * cols + c]) return false
    }
    return true
  }
  const e = 0.05
  return (c, r) => {
    if (c < 0 || r < 0 || c >= cols || r >= rows) return false
    const i = r * cols + c
    const hit = cache.get(i)
    if (hit !== undefined) return hit
    if (solid[i]) {
      cache.set(i, false)
      return false
    }
    const points: [number, number][] = [
      [c + 0.5, r + 0.5],
      [c + e, r + e],
      [c + 1 - e, r + e],
      [c + e, r + 1 - e],
      [c + 1 - e, r + 1 - e],
    ]
    const ok = points.some(([x, y]) => clear(x, y, c, r))
    cache.set(i, ok)
    return ok
  }
}

/** Lichtquelle: Fläche in Feldern, heller Radius in Feldern (dämmrig noch einmal so weit). */
export type LightSource = { col: number; row: number; size: number; bright: number }

/** Lichtquellen der Karte: Gegenstände mit Licht (Katalog oder eigener Wert) plus getragenes Licht. */
export function lightSources(layout: Layout, carried: LightSource[] = []): LightSource[] {
  const out: LightSource[] = []
  for (const o of layout.data.objects ?? []) {
    const meters = o.light_m ?? OBJECT_BY_ID.get(o.type)?.light ?? 0
    if (meters > 0) out.push({ col: Math.floor(o.col), row: Math.floor(o.row), size: Math.max(1, Math.round(Math.max(o.w ?? 1, o.h ?? 1))), bright: meters / 1.5 })
  }
  return [...out, ...carried.filter((c) => c.bright > 0)]
}

/**
 * Helligkeit je Feld: 2 = hell, 1 = dämmrig, 0 = dunkel. Grundlage ist das Umgebungslicht der Karte;
 * Lichtquellen erhellen, was sie „sehen“ (Wände und undurchsichtige Felder werfen Schatten).
 */
export function lightLevels(layout: Layout, sources: LightSource[]): Uint8Array {
  const ambient = layout.data.ambient ?? 'bright'
  const out = new Uint8Array(layout.cols * layout.rows).fill(ambient === 'bright' ? 2 : ambient === 'dim' ? 1 : 0)
  if (ambient === 'bright') return out
  for (const s of sources) {
    const viewer = { col: s.col, row: s.row, size: s.size }
    for (const i of visibleCells(layout, [viewer], Math.floor(s.bright * 2 + 1e-6))) out[i] = Math.max(out[i], 1)
    for (const i of visibleCells(layout, [viewer], Math.floor(s.bright + 1e-6))) out[i] = 2
  }
  return out
}
