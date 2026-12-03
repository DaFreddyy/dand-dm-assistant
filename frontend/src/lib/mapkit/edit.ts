/**
 * Reine Bearbeitungsfunktionen des Kartenbaus. Jede Funktion liefert ein neues Layout
 * (unveränderlich) – so funktionieren Rückgängig/Wiederholen über einfache Schnappschüsse.
 *
 * Koordinaten: Felder (col, row) ab 0; Wände liegen auf Rasterpunkten (x, y) von 0..cols/rows.
 * Intern werden Wände in Einheitsstücke (ein Feld lang) zerlegt und beim Speichern wieder zu
 * möglichst langen Strecken gleicher Art zusammengefasst.
 */
import type { Layout, LayoutData, LayoutLabel, LayoutObject, LayoutWall } from '@/api/mapkit'
import { DOOR_CYCLE, OBJECT_BY_ID, type WallKind } from './catalog'

export type Cell = { col: number; row: number }
export type Point = { x: number; y: number }

export const MAX_CELLS = 150

// ------------------------------------------------------------------ Grundlagen

export function emptyLayout(cols: number, rows: number, fill: string | null = null): Layout {
  return fill ? { cols, rows, data: { palette: [fill], terrain: Array(cols * rows).fill(0), walls: [], objects: [], labels: [] } } : { cols, rows, data: { palette: [], terrain: Array(cols * rows).fill(-1), walls: [], objects: [], labels: [] } }
}

/** Fehlende Felder ergänzen (ältere/leere Daten vom Server). */
export function normalize(layout: Layout): Layout {
  const { cols, rows } = layout
  const d = layout.data
  const terrain = d.terrain?.length === cols * rows ? d.terrain : Array(cols * rows).fill(-1)
  return { cols, rows, data: { version: 1, palette: d.palette ?? [], terrain, walls: d.walls ?? [], objects: d.objects ?? [], labels: d.labels ?? [] } }
}

export function inside(layout: Layout, c: Cell) {
  return c.col >= 0 && c.row >= 0 && c.col < layout.cols && c.row < layout.rows
}

export function terrainAt(layout: Layout, c: Cell): string | null {
  if (!inside(layout, c)) return null
  const i = layout.data.terrain?.[c.row * layout.cols + c.col] ?? -1
  return i >= 0 ? (layout.data.palette?.[i] ?? null) : null
}

let counter = 0
/** Kurze, eindeutige ID für neue Elemente. */
export function newId(prefix: string) {
  counter = (counter + 1) % 1296
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`
}

// ------------------------------------------------------------------ Untergrund

function withPalette(data: LayoutData, id: string | null): [string[], number] {
  const palette = [...(data.palette ?? [])]
  if (id === null) return [palette, -1]
  let idx = palette.indexOf(id)
  if (idx < 0) {
    palette.push(id)
    idx = palette.length - 1
  }
  return [palette, idx]
}

/** Nicht mehr benutzte Paletteneinträge entfernen und Indizes neu vergeben. */
export function compactPalette(data: LayoutData): LayoutData {
  const palette = data.palette ?? []
  const terrain = data.terrain ?? []
  const used = new Set(terrain.filter((t) => t >= 0))
  if (used.size === palette.length) return data
  const map = new Map<number, number>()
  const next: string[] = []
  palette.forEach((id, i) => {
    if (used.has(i)) {
      map.set(i, next.length)
      next.push(id)
    }
  })
  return { ...data, palette: next, terrain: terrain.map((t) => (t >= 0 ? (map.get(t) ?? -1) : -1)) }
}

/** Felder mit einem Untergrund belegen (null = leeren). */
export function paintCells(layout: Layout, cells: Cell[], terrainId: string | null): Layout {
  const [palette, idx] = withPalette(layout.data, terrainId)
  const terrain = [...(layout.data.terrain ?? [])]
  let changed = false
  for (const c of cells) {
    if (!inside(layout, c)) continue
    const i = c.row * layout.cols + c.col
    if (terrain[i] !== idx) {
      terrain[i] = idx
      changed = true
    }
  }
  if (!changed) return layout
  return { ...layout, data: compactPalette({ ...layout.data, palette, terrain }) }
}

export function rectCells(a: Cell, b: Cell): Cell[] {
  const out: Cell[] = []
  for (let row = Math.min(a.row, b.row); row <= Math.max(a.row, b.row); row++)
    for (let col = Math.min(a.col, b.col); col <= Math.max(a.col, b.col); col++) out.push({ col, row })
  return out
}

/** Pinsel: quadratischer Bereich um das Feld (Größe 1, 3, 5 …). */
export function brushCells(center: Cell, size: number): Cell[] {
  const r = Math.floor(size / 2)
  return rectCells({ col: center.col - r, row: center.row - r }, { col: center.col + r, row: center.row + r })
}

/** Zusammenhängende Fläche gleichen Untergrunds füllen (4er-Nachbarschaft). */
export function floodFill(layout: Layout, start: Cell, terrainId: string | null): Layout {
  if (!inside(layout, start)) return layout
  const terrain = layout.data.terrain ?? []
  const { cols, rows } = layout
  const target = terrain[start.row * cols + start.col]
  const seen = new Uint8Array(cols * rows)
  const cells: Cell[] = []
  const stack = [start.row * cols + start.col]
  while (stack.length) {
    const i = stack.pop()!
    if (seen[i] || terrain[i] !== target) continue
    seen[i] = 1
    const col = i % cols
    const row = (i - col) / cols
    cells.push({ col, row })
    if (col > 0) stack.push(i - 1)
    if (col < cols - 1) stack.push(i + 1)
    if (row > 0) stack.push(i - cols)
    if (row < rows - 1) stack.push(i + cols)
  }
  return paintCells(layout, cells, terrainId)
}

// ------------------------------------------------------------------ Wände

type Unit = { x1: number; y1: number; x2: number; y2: number }

/** Schlüssel eines Einheitsstücks – Endpunkte sortiert, damit Richtung egal ist. */
export function unitKey(u: Unit): string {
  const a = u.x1 < u.x2 || (u.x1 === u.x2 && u.y1 <= u.y2)
  return a ? `${u.x1},${u.y1},${u.x2},${u.y2}` : `${u.x2},${u.y2},${u.x1},${u.y1}`
}

function parseKey(key: string): Unit {
  const [x1, y1, x2, y2] = key.split(',').map(Number)
  return { x1, y1, x2, y2 }
}

/** Strecke in Einheitsstücke zerlegen (waagerecht, senkrecht oder 45°). */
export function units(w: Unit): Unit[] {
  const n = Math.max(Math.abs(w.x2 - w.x1), Math.abs(w.y2 - w.y1))
  const sx = Math.sign(w.x2 - w.x1)
  const sy = Math.sign(w.y2 - w.y1)
  return Array.from({ length: n }, (_, i) => ({ x1: w.x1 + i * sx, y1: w.y1 + i * sy, x2: w.x1 + (i + 1) * sx, y2: w.y1 + (i + 1) * sy }))
}

export function wallMap(walls: readonly LayoutWall[]): Map<string, WallKind> {
  const m = new Map<string, WallKind>()
  for (const w of walls) for (const u of units(w)) m.set(unitKey(u), (w.kind ?? 'wall') as WallKind)
  return m
}

/** Einheitsstücke zu möglichst langen Strecken gleicher Art zusammenfassen. */
export function mergeWalls(m: Map<string, WallKind>): LayoutWall[] {
  const left = new Map(m)
  const out: LayoutWall[] = []
  const dirs = [
    [1, 0],
    [0, 1],
    [1, 1],
    [1, -1],
  ]
  // stabile Reihenfolge
  const keys = [...left.keys()].sort()
  for (const key of keys) {
    const kind = left.get(key)
    if (kind === undefined) continue
    const u = parseKey(key)
    const dx = u.x2 - u.x1
    const dy = u.y2 - u.y1
    const dir = dirs.find(([a, b]) => a === dx && b === dy) ?? [dx, dy]
    // Türen, Fenster usw. bleiben einzeln (jede Tür lässt sich getrennt schalten)
    if (kind !== 'wall') {
      left.delete(key)
      out.push({ id: `w${u.x1}_${u.y1}_${u.x2}_${u.y2}`, ...u, kind })
      continue
    }
    // an den Anfang der Strecke zurücklaufen
    let sx = u.x1
    let sy = u.y1
    while (left.get(unitKey({ x1: sx - dir[0], y1: sy - dir[1], x2: sx, y2: sy })) === 'wall') {
      sx -= dir[0]
      sy -= dir[1]
    }
    let ex = sx
    let ey = sy
    while (left.get(unitKey({ x1: ex, y1: ey, x2: ex + dir[0], y2: ey + dir[1] })) === 'wall') {
      left.delete(unitKey({ x1: ex, y1: ey, x2: ex + dir[0], y2: ey + dir[1] }))
      ex += dir[0]
      ey += dir[1]
    }
    if (ex === sx && ey === sy) continue
    out.push({ id: `w${sx}_${sy}_${ex}_${ey}`.slice(0, 40), x1: sx, y1: sy, x2: ex, y2: ey, kind: 'wall' })
  }
  return out
}

function setWalls(layout: Layout, m: Map<string, WallKind>): Layout {
  return { ...layout, data: { ...layout.data, walls: mergeWalls(m) } }
}

/** Gerade auf 0°/45°/90° einrasten (Endpunkt wird angepasst). */
export function snapLine(a: Point, b: Point): Point {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const adx = Math.abs(dx)
  const ady = Math.abs(dy)
  if (adx > 2 * ady) return { x: b.x, y: a.y }
  if (ady > 2 * adx) return { x: a.x, y: b.y }
  const n = Math.max(adx, ady)
  return { x: a.x + Math.sign(dx) * n, y: a.y + Math.sign(dy) * n }
}

export function addWall(layout: Layout, a: Point, b: Point, kind: WallKind = 'wall'): Layout {
  const end = snapLine(a, b)
  if (end.x === a.x && end.y === a.y) return layout
  const m = wallMap(layout.data.walls ?? [])
  for (const u of units({ x1: a.x, y1: a.y, x2: end.x, y2: end.y })) {
    if (Math.max(u.x1, u.x2) > layout.cols || Math.max(u.y1, u.y2) > layout.rows || Math.min(u.x1, u.x2, u.y1, u.y2) < 0) continue
    m.set(unitKey(u), kind)
  }
  return setWalls(layout, m)
}

export function removeWallUnit(layout: Layout, key: string): Layout {
  const m = wallMap(layout.data.walls ?? [])
  if (!m.delete(key)) return layout
  return setWalls(layout, m)
}

/** Tür setzen bzw. Art weiterschalten. Ohne Wand an der Stelle wird `kind` gesetzt. */
export function setDoor(layout: Layout, key: string, kind: WallKind): Layout {
  const m = wallMap(layout.data.walls ?? [])
  const current = m.get(key)
  let next: WallKind = kind
  if (current === kind) next = DOOR_CYCLE[(DOOR_CYCLE.indexOf(kind) + 1) % DOOR_CYCLE.length]
  m.set(key, next)
  return setWalls(layout, m)
}

/**
 * Nächstes Rand-Einheitsstück unter einem Punkt (in Feldeinheiten), wenn er nah genug an einer
 * Rasterlinie liegt. Nur waagerechte und senkrechte Kanten.
 */
export function edgeAt(layout: Layout, p: Point, tolerance = 0.3): string | null {
  const gx = Math.round(p.x)
  const gy = Math.round(p.y)
  const dv = Math.abs(p.x - gx) // Abstand zur senkrechten Linie
  const dh = Math.abs(p.y - gy) // Abstand zur waagerechten Linie
  const options: { d: number; u: Unit }[] = []
  if (dh <= tolerance) {
    const x = Math.floor(p.x)
    options.push({ d: dh, u: { x1: x, y1: gy, x2: x + 1, y2: gy } })
  }
  if (dv <= tolerance) {
    const y = Math.floor(p.y)
    options.push({ d: dv, u: { x1: gx, y1: y, x2: gx, y2: y + 1 } })
  }
  options.sort((a, b) => a.d - b.d)
  const best = options[0]?.u
  if (!best) return null
  if (Math.min(best.x1, best.y1) < 0 || Math.max(best.x2) > layout.cols || Math.max(best.y2) > layout.rows) return null
  return unitKey(best)
}

/** Wand (zusammengefasste Strecke), die ein Einheitsstück enthält. */
export function wallContaining(layout: Layout, key: string): LayoutWall | null {
  return (layout.data.walls ?? []).find((w) => units(w).some((u) => unitKey(u) === key)) ?? null
}

export function removeWalls(layout: Layout, ids: ReadonlySet<string>): Layout {
  const walls = layout.data.walls ?? []
  if (!walls.some((w) => ids.has(w.id))) return layout
  return { ...layout, data: { ...layout.data, walls: walls.filter((w) => !ids.has(w.id)) } }
}

/** Raum: Boden füllen und rundum Wände ziehen (vorhandene Türen auf dem Rand bleiben). */
export function addRoom(layout: Layout, a: Cell, b: Cell, floor: string | null): Layout {
  const c1 = { col: Math.max(0, Math.min(a.col, b.col)), row: Math.max(0, Math.min(a.row, b.row)) }
  const c2 = { col: Math.min(layout.cols - 1, Math.max(a.col, b.col)), row: Math.min(layout.rows - 1, Math.max(a.row, b.row)) }
  let next = floor ? paintCells(layout, rectCells(c1, c2), floor) : layout
  const m = wallMap(next.data.walls ?? [])
  const x1 = c1.col
  const y1 = c1.row
  const x2 = c2.col + 1
  const y2 = c2.row + 1
  const ring = [...units({ x1, y1, x2, y2: y1 }), ...units({ x1: x2, y1, x2, y2 }), ...units({ x1, y1: y2, x2, y2 }), ...units({ x1, y1, x2: x1, y2 })]
  for (const u of ring) {
    const k = unitKey(u)
    if (!m.has(k)) m.set(k, 'wall')
  }
  // Wände im Inneren des Raums entfernen
  for (const [k] of m) {
    const u = parseKey(k)
    const mx = (u.x1 + u.x2) / 2
    const my = (u.y1 + u.y2) / 2
    if (mx > x1 && mx < x2 && my > y1 && my < y2) m.delete(k)
  }
  next = setWalls(next, m)
  return next
}

// ------------------------------------------------------------------ Objekte

export function objectAt(layout: Layout, c: Cell): LayoutObject | null {
  const objs = layout.data.objects ?? []
  for (let i = objs.length - 1; i >= 0; i--) {
    const o = objs[i]
    if (c.col >= o.col && c.col < o.col + (o.w ?? 1) && c.row >= o.row && c.row < o.row + (o.h ?? 1)) return o
  }
  return null
}

export function addObject(layout: Layout, type: string, at: Cell, rot = 0): { layout: Layout; id: string } {
  const def = OBJECT_BY_ID.get(type)
  const turned = rot === 90 || rot === 270
  const w = turned ? (def?.h ?? 1) : (def?.w ?? 1)
  const h = turned ? (def?.w ?? 1) : (def?.h ?? 1)
  const col = Math.max(0, Math.min(layout.cols - w, at.col))
  const row = Math.max(0, Math.min(layout.rows - h, at.row))
  const id = newId('o')
  const obj: LayoutObject = { id, type, col, row, w, h, rot, hidden: def?.hidden ?? false, label: null }
  return { layout: { ...layout, data: { ...layout.data, objects: [...(layout.data.objects ?? []), obj] } }, id }
}

export function updateObjects(layout: Layout, ids: ReadonlySet<string>, fn: (o: LayoutObject) => LayoutObject): Layout {
  return { ...layout, data: { ...layout.data, objects: (layout.data.objects ?? []).map((o) => (ids.has(o.id) ? fn(o) : o)) } }
}

export function moveObjects(layout: Layout, ids: ReadonlySet<string>, dc: number, dr: number): Layout {
  if (!dc && !dr) return layout
  return updateObjects(layout, ids, (o) => ({
    ...o,
    col: Math.max(0, Math.min(layout.cols - (o.w ?? 1), o.col + dc)),
    row: Math.max(0, Math.min(layout.rows - (o.h ?? 1), o.row + dr)),
  }))
}

/** Um 90° drehen; Breite und Höhe tauschen, Mittelpunkt bleibt (soweit es aufs Raster passt). */
export function rotateObjects(layout: Layout, ids: ReadonlySet<string>, dir: 1 | -1 = 1): Layout {
  return updateObjects(layout, ids, (o) => {
    const w = o.w ?? 1
    const h = o.h ?? 1
    const col = Math.round(o.col + (w - h) / 2)
    const row = Math.round(o.row + (h - w) / 2)
    return {
      ...o,
      w: h,
      h: w,
      rot: (((o.rot ?? 0) + dir * 90) % 360 + 360) % 360,
      col: Math.max(0, Math.min(layout.cols - h, col)),
      row: Math.max(0, Math.min(layout.rows - w, row)),
    }
  })
}

export function removeObjects(layout: Layout, ids: ReadonlySet<string>): Layout {
  const objects = layout.data.objects ?? []
  if (!objects.some((o) => ids.has(o.id))) return layout
  return { ...layout, data: { ...layout.data, objects: objects.filter((o) => !ids.has(o.id)) } }
}

export function duplicateObjects(layout: Layout, ids: ReadonlySet<string>): { layout: Layout; ids: Set<string> } {
  const copies = (layout.data.objects ?? [])
    .filter((o) => ids.has(o.id))
    .map((o) => ({ ...o, id: newId('o'), col: Math.min(layout.cols - (o.w ?? 1), o.col + 1), row: Math.min(layout.rows - (o.h ?? 1), o.row + 1) }))
  return { layout: { ...layout, data: { ...layout.data, objects: [...(layout.data.objects ?? []), ...copies] } }, ids: new Set(copies.map((c) => c.id)) }
}

// ------------------------------------------------------------------ Beschriftungen

export function labelAt(layout: Layout, c: Cell): LayoutLabel | null {
  return (layout.data.labels ?? []).findLast((l) => Math.floor(l.col) === c.col && Math.floor(l.row) === c.row) ?? null
}

export function addLabel(layout: Layout, at: Cell, text: string, dmOnly = true): { layout: Layout; id: string } {
  const id = newId('l')
  const label: LayoutLabel = { id, col: at.col, row: at.row, text, dm_only: dmOnly }
  return { layout: { ...layout, data: { ...layout.data, labels: [...(layout.data.labels ?? []), label] } }, id }
}

export function updateLabel(layout: Layout, id: string, patch: Partial<LayoutLabel>): Layout {
  return { ...layout, data: { ...layout.data, labels: (layout.data.labels ?? []).map((l) => (l.id === id ? { ...l, ...patch } : l)) } }
}

export function removeLabels(layout: Layout, ids: ReadonlySet<string>): Layout {
  const labels = layout.data.labels ?? []
  if (!labels.some((l) => ids.has(l.id))) return layout
  return { ...layout, data: { ...layout.data, labels: labels.filter((l) => !ids.has(l.id)) } }
}

// ------------------------------------------------------------------ Radierer

/** Oberstes an der Stelle entfernen: Beschriftung, dann Objekt, dann Wand an der Kante, dann Untergrund. */
export function eraseAt(layout: Layout, p: Point): Layout {
  const c = { col: Math.floor(p.x), row: Math.floor(p.y) }
  const edge = edgeAt(layout, p, 0.18)
  if (edge && wallMap(layout.data.walls ?? []).has(edge)) return removeWallUnit(layout, edge)
  const label = labelAt(layout, c)
  if (label) return removeLabels(layout, new Set([label.id]))
  const obj = objectAt(layout, c)
  if (obj) return removeObjects(layout, new Set([obj.id]))
  return paintCells(layout, [c], null)
}

// ------------------------------------------------------------------ Größe

/** Kartengröße ändern; dx/dy verschieben den Inhalt (Rand links/oben anfügen oder abschneiden). */
export function resize(layout: Layout, cols: number, rows: number, dx = 0, dy = 0): Layout {
  cols = Math.max(1, Math.min(MAX_CELLS, Math.round(cols)))
  rows = Math.max(1, Math.min(MAX_CELLS, Math.round(rows)))
  const old = layout.data.terrain ?? []
  const terrain = Array(cols * rows).fill(-1)
  for (let r = 0; r < layout.rows; r++)
    for (let c = 0; c < layout.cols; c++) {
      const nc = c + dx
      const nr = r + dy
      if (nc >= 0 && nr >= 0 && nc < cols && nr < rows) terrain[nr * cols + nc] = old[r * layout.cols + c] ?? -1
    }
  const m = wallMap(layout.data.walls ?? [])
  const moved = new Map<string, WallKind>()
  for (const [k, kind] of m) {
    const u = parseKey(k)
    const n = { x1: u.x1 + dx, y1: u.y1 + dy, x2: u.x2 + dx, y2: u.y2 + dy }
    if (Math.min(n.x1, n.x2, n.y1, n.y2) >= 0 && Math.max(n.x1, n.x2) <= cols && Math.max(n.y1, n.y2) <= rows) moved.set(unitKey(n), kind)
  }
  const objects = (layout.data.objects ?? [])
    .map((o) => ({ ...o, col: o.col + dx, row: o.row + dy }))
    .filter((o) => o.col >= 0 && o.row >= 0 && o.col + (o.w ?? 1) <= cols && o.row + (o.h ?? 1) <= rows)
  const labels = (layout.data.labels ?? []).map((l) => ({ ...l, col: l.col + dx, row: l.row + dy })).filter((l) => l.col >= 0 && l.row >= 0 && l.col < cols && l.row < rows)
  return { cols, rows, data: compactPalette({ ...layout.data, terrain, walls: mergeWalls(moved), objects, labels }) }
}

/** Art eines einzelnen Wandstücks setzen (z. B. Tür öffnen auf der Kampfkarte). */
export function setWallKind(layout: Layout, key: string, kind: WallKind): Layout {
  const m = wallMap(layout.data.walls ?? [])
  if (m.get(key) === kind) return layout
  m.set(key, kind)
  return setWalls(layout, m)
}

// ------------------------------------------------------------------ Ausschnitte (Bausteine)

export type Region = { c1: number; r1: number; c2: number; r2: number }

export function normRegion(a: Cell, b: Cell): Region {
  return { c1: Math.min(a.col, b.col), r1: Math.min(a.row, b.row), c2: Math.max(a.col, b.col), r2: Math.max(a.row, b.row) }
}

/** Ausschnitt als eigenes kleines Layout (Untergrund, Wände auf Rand und innen, Gegenstände ganz darin, Texte). */
export function extractRegion(layout: Layout, reg: Region): Layout {
  const cols = reg.c2 - reg.c1 + 1
  const rows = reg.r2 - reg.r1 + 1
  const pal = layout.data.palette ?? []
  const ter = layout.data.terrain ?? []
  const ids: (string | null)[] = []
  for (let r = reg.r1; r <= reg.r2; r++)
    for (let c = reg.c1; c <= reg.c2; c++) {
      const t = ter[r * layout.cols + c] ?? -1
      ids.push(t >= 0 ? pal[t] : null)
    }
  const palette = [...new Set(ids.filter((x): x is string => !!x))]
  const terrain = ids.map((id) => (id ? palette.indexOf(id) : -1))
  const m = new Map<string, WallKind>()
  for (const [k, kind] of wallMap(layout.data.walls ?? [])) {
    const u = parseKey(k)
    if (Math.min(u.x1, u.x2) >= reg.c1 && Math.max(u.x1, u.x2) <= reg.c2 + 1 && Math.min(u.y1, u.y2) >= reg.r1 && Math.max(u.y1, u.y2) <= reg.r2 + 1)
      m.set(unitKey({ x1: u.x1 - reg.c1, y1: u.y1 - reg.r1, x2: u.x2 - reg.c1, y2: u.y2 - reg.r1 }), kind)
  }
  const objects = (layout.data.objects ?? [])
    .filter((o) => o.col >= reg.c1 && o.row >= reg.r1 && o.col + (o.w ?? 1) <= reg.c2 + 1 && o.row + (o.h ?? 1) <= reg.r2 + 1)
    .map((o) => ({ ...o, col: o.col - reg.c1, row: o.row - reg.r1 }))
  const labels = (layout.data.labels ?? [])
    .filter((l) => l.col >= reg.c1 && l.row >= reg.r1 && l.col <= reg.c2 && l.row <= reg.r2)
    .map((l) => ({ ...l, col: l.col - reg.c1, row: l.row - reg.r1 }))
  return { cols, rows, data: { version: 1, palette, terrain, walls: mergeWalls(m), objects, labels } }
}

/** Ausschnitt einsetzen (linke obere Ecke `at`). Leere Felder des Ausschnitts lassen den Untergrund stehen. */
export function pasteRegion(layout: Layout, stamp: Layout, at: Cell): Layout {
  let next = layout
  const pal = stamp.data.palette ?? []
  const ter = stamp.data.terrain ?? []
  const byTerrain = new Map<string, Cell[]>()
  for (let r = 0; r < stamp.rows; r++)
    for (let c = 0; c < stamp.cols; c++) {
      const t = ter[r * stamp.cols + c] ?? -1
      if (t < 0) continue
      const list = byTerrain.get(pal[t]) ?? []
      list.push({ col: at.col + c, row: at.row + r })
      byTerrain.set(pal[t], list)
    }
  for (const [id, cells] of byTerrain) next = paintCells(next, cells, id)
  const m = wallMap(next.data.walls ?? [])
  for (const [k, kind] of wallMap(stamp.data.walls ?? [])) {
    const u = parseKey(k)
    const n = { x1: u.x1 + at.col, y1: u.y1 + at.row, x2: u.x2 + at.col, y2: u.y2 + at.row }
    if (Math.min(n.x1, n.x2, n.y1, n.y2) >= 0 && Math.max(n.x1, n.x2) <= layout.cols && Math.max(n.y1, n.y2) <= layout.rows) m.set(unitKey(n), kind)
  }
  const objects = (stamp.data.objects ?? [])
    .map((o) => ({ ...o, id: newId('o'), col: o.col + at.col, row: o.row + at.row }))
    .filter((o) => o.col >= 0 && o.row >= 0 && o.col + (o.w ?? 1) <= layout.cols && o.row + (o.h ?? 1) <= layout.rows)
  const labels = (stamp.data.labels ?? [])
    .map((l) => ({ ...l, id: newId('l'), col: l.col + at.col, row: l.row + at.row }))
    .filter((l) => l.col >= 0 && l.row >= 0 && l.col < layout.cols && l.row < layout.rows)
  return {
    ...next,
    data: { ...next.data, walls: mergeWalls(m), objects: [...(next.data.objects ?? []), ...objects], labels: [...(next.data.labels ?? []), ...labels] },
  }
}

/** Alles in einem Ausschnitt entfernen (Untergrund, Wände darin und auf dem Rand, Gegenstände, Texte). */
export function clearRegion(layout: Layout, reg: Region): Layout {
  let next = paintCells(layout, rectCells({ col: reg.c1, row: reg.r1 }, { col: reg.c2, row: reg.r2 }), null)
  const m = wallMap(next.data.walls ?? [])
  for (const k of [...m.keys()]) {
    const u = parseKey(k)
    if (Math.min(u.x1, u.x2) >= reg.c1 && Math.max(u.x1, u.x2) <= reg.c2 + 1 && Math.min(u.y1, u.y2) >= reg.r1 && Math.max(u.y1, u.y2) <= reg.r2 + 1) m.delete(k)
  }
  const touches = (c: number, r: number, w: number, h: number) => c < reg.c2 + 1 && c + w > reg.c1 && r < reg.r2 + 1 && r + h > reg.r1
  next = {
    ...next,
    data: {
      ...next.data,
      walls: mergeWalls(m),
      objects: (next.data.objects ?? []).filter((o) => !touches(o.col, o.row, o.w ?? 1, o.h ?? 1)),
      labels: (next.data.labels ?? []).filter((l) => !touches(l.col, l.row, 1, 1)),
    },
  }
  return next
}
