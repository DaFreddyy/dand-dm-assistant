/**
 * Regelwirkung gebauter Karten auf der Kampfkarte (Regeln 2024):
 *  - Bewegung: jedes Feld 1,5 m (auch diagonal), schwieriges Gelände kostet 1,5 m extra,
 *    Schwimmen ohne Schwimmbewegung ebenso; nicht betretbare Felder und Wände blockieren.
 *  - Deckung: Ecken-Methode – von der günstigsten Ecke des Angreifers Linien zu den vier Ecken
 *    des Zielfelds: 1–2 verdeckt = halbe, 3 = Dreiviertel-, 4 = volle Deckung; Gegenstände
 *    auf einer freien Linie geben ihre eigene Deckung.
 * Die Prüfungen sind Hinweise für den DM – die App verhindert nichts.
 */
import type { Layout } from '@/api/mapkit'
import { type Cell, type Size, squares } from '@/lib/battle'
import { type Cover, OBJECT_BY_ID, TERRAIN_BY_ID, WALL_KINDS } from './catalog'
import { unitKey, units } from './edit'

const BLOCKING_WALLS = new Set(WALL_KINDS.filter((k) => k.blocksMove).map((k) => k.value as string))
/** Wandarten, durch die man nicht hindurchsieht/-zielt (Fenster und Fallgitter lassen durchsehen). */
const SIGHT_WALLS = new Set(['wall', 'door', 'door_locked', 'secret_door', 'curtain'])

export type MoveRules = {
  cols: number
  rows: number
  /** Kosten je Feld: 1 normal, 2 schwierig, Infinity nicht betretbar */
  cost: Float32Array
  /** Gründe je Feld (für Hinweise) */
  reason: (string | null)[]
  /** Einheitsstücke von Wänden, die Bewegung blockieren */
  walls: Set<string>
}

export function moveRules(layout: Layout): MoveRules {
  const { cols, rows } = layout
  const cost = new Float32Array(cols * rows).fill(1)
  const reason: (string | null)[] = Array(cols * rows).fill(null)
  const palette = layout.data.palette ?? []
  const terrain = layout.data.terrain ?? []
  for (let i = 0; i < cols * rows; i++) {
    const t = TERRAIN_BY_ID.get(palette[terrain[i]] ?? '')
    if (!t) continue
    if (t.blocksMove) {
      cost[i] = Infinity
      reason[i] = t.label
    } else if (t.difficult || t.swim) {
      cost[i] = 2
      reason[i] = t.label
    }
  }
  for (const o of layout.data.objects ?? []) {
    const def = OBJECT_BY_ID.get(o.type)
    if (!def || (!def.blocksMove && !def.difficult)) continue
    for (let r = Math.floor(o.row); r < Math.ceil(o.row + (o.h ?? 1)); r++)
      for (let c = Math.floor(o.col); c < Math.ceil(o.col + (o.w ?? 1)); c++) {
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue
        const i = r * cols + c
        if (def.blocksMove) cost[i] = Infinity
        else if (cost[i] !== Infinity) cost[i] = 2
        reason[i] = def.label
      }
  }
  const walls = new Set<string>()
  for (const w of layout.data.walls ?? []) if (BLOCKING_WALLS.has(w.kind ?? 'wall')) for (const u of units(w)) walls.add(unitKey(u))
  return { cols, rows, cost, reason, walls }
}

/** Gibt es eine Wand zwischen Feld (c, r) und seinem Nachbarn in Richtung (dc, dr) (nur waagerecht/senkrecht)? */
function edgeBlocked(m: MoveRules, c: number, r: number, dc: number, dr: number): boolean {
  if (dc === 1) return m.walls.has(unitKey({ x1: c + 1, y1: r, x2: c + 1, y2: r + 1 }))
  if (dc === -1) return m.walls.has(unitKey({ x1: c, y1: r, x2: c, y2: r + 1 }))
  if (dr === 1) return m.walls.has(unitKey({ x1: c, y1: r + 1, x2: c + 1, y2: r + 1 }))
  return m.walls.has(unitKey({ x1: c, y1: r, x2: c + 1, y2: r }))
}

/** Schritt einer Figur (n×n Felder, linke obere Ecke a) um ein Feld blockiert? */
function orthoBlocked(m: MoveRules, a: Cell, dc: number, dr: number, n: number): boolean {
  for (let k = 0; k < n; k++) {
    if (dc !== 0) {
      const c = dc > 0 ? a.col + n - 1 : a.col
      if (edgeBlocked(m, c, a.row + k, dc, 0)) return true
    } else {
      const r = dr > 0 ? a.row + n - 1 : a.row
      if (edgeBlocked(m, a.col + k, r, 0, dr)) return true
    }
  }
  return false
}

function stepBlocked(m: MoveRules, a: Cell, dc: number, dr: number, n: number): boolean {
  if (dc === 0 || dr === 0) return orthoBlocked(m, a, dc, dr, n)
  // diagonal: nur blockiert, wenn beide Umwege über die Nachbarfelder durch Wände versperrt sind
  const viaH = orthoBlocked(m, a, dc, 0, n) || orthoBlocked(m, { col: a.col + dc, row: a.row }, 0, dr, n)
  const viaV = orthoBlocked(m, a, 0, dr, n) || orthoBlocked(m, { col: a.col, row: a.row + dr }, dc, 0, n)
  return viaH && viaV
}

/** Kosten, um eine n×n-Figur mit linker oberer Ecke auf `a` zu stellen (teuerstes belegtes Feld). */
export function footprintCost(m: MoveRules, a: Cell, n = 1): number {
  if (a.col < 0 || a.row < 0 || a.col + n > m.cols || a.row + n > m.rows) return Infinity
  let worst = 1
  for (let r = a.row; r < a.row + n; r++)
    for (let c = a.col; c < a.col + n; c++) {
      const v = m.cost[r * m.cols + c]
      if (v > worst) worst = v
      if (worst === Infinity) return worst
    }
  return worst
}

export type Path = {
  /** Felder vom Start bis zum Ziel (inkl. beider) */
  cells: Cell[]
  /** Kosten in Feldern (× 1,5 m) */
  cost: number
  /** Schritte über schwieriges Gelände */
  difficult: number
}

/**
 * Günstigster Weg (Dijkstra mit Chebyshev-Schätzung = A*) für eine Figur der Kantenlänge n.
 * `occupied`: Felder anderer Figuren (Schlüssel "col:row") – Verbündete dürfen durchquert werden,
 * das berücksichtigt die App nicht; Figuren werden ignoriert, wenn nicht übergeben.
 * Liefert null, wenn das Ziel nicht erreichbar ist.
 */
export function findPath(m: MoveRules, start: Cell, goal: Cell, n = 1, maxCost = 400): Path | null {
  if (footprintCost(m, goal, n) === Infinity) return null
  const W = m.cols
  const idx = (c: number, r: number) => r * W + c
  const dist = new Float32Array(m.cols * m.rows).fill(Infinity)
  const prev = new Int32Array(m.cols * m.rows).fill(-1)
  const s = idx(start.col, start.row)
  const g = idx(goal.col, goal.row)
  dist[s] = 0
  // Kosten sind kleine ganze Zahlen → Bucket-Queue
  const h = (c: number, r: number) => Math.max(Math.abs(c - goal.col), Math.abs(r - goal.row))
  const buckets: number[][] = []
  const push = (i: number, f: number) => (buckets[f] ??= []).push(i)
  push(s, h(start.col, start.row))
  const steps = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]
  for (let f = 0; f < buckets.length && f <= maxCost * 2; f++) {
    const bucket = buckets[f]
    if (!bucket) continue
    while (bucket.length) {
      const i = bucket.pop()!
      const c = i % W
      const r = (i - c) / W
      if (dist[i] + h(c, r) !== f) continue // veralteter Eintrag
      if (i === g) return build()
      for (const [dc, dr] of steps) {
        const nc = c + dc
        const nr = r + dr
        if (nc < 0 || nr < 0 || nc + n > m.cols || nr + n > m.rows) continue
        const step = footprintCost(m, { col: nc, row: nr }, n)
        if (step === Infinity || stepBlocked(m, { col: c, row: r }, dc, dr, n)) continue
        const j = idx(nc, nr)
        const d = dist[i] + step
        if (d < dist[j] && d <= maxCost) {
          dist[j] = d
          prev[j] = i
          push(j, d + h(nc, nr))
        }
      }
    }
  }
  return null

  function build(): Path {
    const cells: Cell[] = []
    let difficult = 0
    for (let i = g; i !== -1; i = prev[i]) {
      const c = i % W
      cells.push({ col: c, row: (i - c) / W })
    }
    cells.reverse()
    for (let k = 1; k < cells.length; k++) if (footprintCost(m, cells[k], n) > 1) difficult++
    return { cells, cost: dist[g], difficult }
  }
}

/** Kreuzt die gerade Linie zwischen zwei Feldern eine blockierende Wand? (Hinweis beim Ziehen) */
export function crossesWall(m: MoveRules, a: Cell, b: Cell): boolean {
  let cur = { ...a }
  while (cur.col !== b.col || cur.row !== b.row) {
    const dc = Math.sign(b.col - cur.col)
    const dr = Math.sign(b.row - cur.row)
    if (stepBlocked(m, cur, dc, dr, 1)) return true
    cur = { col: cur.col + dc, row: cur.row + dr }
  }
  return false
}

// ------------------------------------------------------------------ Deckung

type Seg = { x1: number; y1: number; x2: number; y2: number }

function segmentsIntersect(a: Seg, b: Seg): boolean {
  const d = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
  const d1 = d(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1)
  const d2 = d(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2)
  const d3 = d(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1)
  const d4 = d(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2)
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
}

function segmentHitsRect(s: Seg, x: number, y: number, w: number, h: number): boolean {
  const inside = (px: number, py: number) => px > x && px < x + w && py > y && py < y + h
  if (inside(s.x1, s.y1) || inside(s.x2, s.y2)) return true
  return (
    segmentsIntersect(s, { x1: x, y1: y, x2: x + w, y2: y }) ||
    segmentsIntersect(s, { x1: x + w, y1: y, x2: x + w, y2: y + h }) ||
    segmentsIntersect(s, { x1: x, y1: y + h, x2: x + w, y2: y + h }) ||
    segmentsIntersect(s, { x1: x, y1: y, x2: x, y2: y + h })
  )
}

const COVER_RANK: Record<Cover | 'none', number> = { none: 0, half: 1, three_quarters: 2, total: 3 }
export type CoverResult = { cover: Cover | 'none'; source: string | null }

export const COVER_LABEL: Record<Cover | 'none', string> = {
  none: 'keine Deckung',
  half: 'halbe Deckung (+2 RK und GE-Rettung)',
  three_quarters: 'Dreivierteldeckung (+5 RK und GE-Rettung)',
  total: 'volle Deckung (nicht direkt angreifbar)',
}

/** Eine andere Kreatur zwischen Angreifer und Ziel – gibt nach den Regeln 2024 halbe Deckung */
export type CoverCreature = { col: number; row: number; size: number; name: string }

/** Rand, um den eine Kreatur für die Deckung schmaler gilt – Linien, die nur ihre Ecke streifen, zählen nicht */
const CREATURE_INSET = 0.15

/**
 * Andere Figuren als Deckung: platziert, auf derselben Ebene, nicht kampfunfähig (0 TP),
 * weder Angreifer noch Ziel.
 */
export function coverCreatures<
  T extends { id: number; name: string; col: number | null; row: number | null; level?: number | null; size?: Size | null; hp_max?: number | null; hp_current?: number | null },
>(all: T[], attacker: T, target: T): CoverCreature[] {
  const level = attacker.level ?? 0
  return all
    .filter((c) => c.id !== attacker.id && c.id !== target.id && c.col !== null && c.row !== null && (c.level ?? 0) === level)
    .filter((c) => !((c.hp_max ?? 0) > 0 && (c.hp_current ?? c.hp_max ?? 0) <= 0))
    .map((c) => ({ col: c.col!, row: c.row!, size: squares(c.size), name: c.name }))
}

/**
 * Deckung eines Ziels (n×n ab `target`) gegenüber einem Angreifer (m×m ab `attacker`).
 * Für große Ziele zählt das günstigste Zielfeld (der Angreifer sucht sich die beste Linie).
 * `creatures`: andere Figuren dazwischen geben halbe Deckung (Regeln 2024).
 */
export function coverBetween(layout: Layout, attacker: Cell, attackerSize: number, target: Cell, targetSize: number, creatures: CoverCreature[] = []): CoverResult {
  const walls: Seg[] = (layout.data.walls ?? []).filter((w) => SIGHT_WALLS.has(w.kind ?? 'wall'))
  const railings: Seg[] = (layout.data.walls ?? []).filter((w) => w.kind === 'railing')
  const objects = (layout.data.objects ?? [])
    .map((o) => ({ o, def: OBJECT_BY_ID.get(o.type) }))
    .filter((x): x is { o: (typeof x)['o']; def: NonNullable<(typeof x)['def']> } => !!x.def?.cover)
  const e = 0.02 // Ecken minimal nach innen, damit Linien an Wandenden nicht „streifen“
  const cornersOf = (c: number, r: number, s: number) => [
    { x: c + e, y: r + e },
    { x: c + s - e, y: r + e },
    { x: c + e, y: r + s - e },
    { x: c + s - e, y: r + s - e },
  ]
  // Angreifer: alle Ecken seines Platzes
  const from = cornersOf(attacker.col, attacker.row, attackerSize)
  let best: CoverResult = { cover: 'total', source: 'Wand' }
  for (let tr = target.row; tr < target.row + targetSize; tr++)
    for (let tc = target.col; tc < target.col + targetSize; tc++) {
      const to = cornersOf(tc, tr, 1)
      const overlaps = (o: { col: number; row: number; w?: number; h?: number }, c: number, r: number, s: number) =>
        o.col < c + s && o.col + (o.w ?? 1) > c && o.row < r + s && o.row + (o.h ?? 1) > r
      const blockers = objects.filter(({ o }) => !overlaps(o, attacker.col, attacker.row, attackerSize) && !overlaps(o, tc, tr, 1))
      const between = creatures.filter((k) => !overlaps({ ...k, w: k.size, h: k.size }, attacker.col, attacker.row, attackerSize) && !overlaps({ ...k, w: k.size, h: k.size }, tc, tr, 1))
      for (const a of from) {
        let blocked = 0
        let objectCover: CoverResult = { cover: 'none', source: null }
        for (const b of to) {
          const line = { x1: a.x, y1: a.y, x2: b.x, y2: b.y }
          if (walls.some((w) => segmentsIntersect(line, w))) {
            blocked++
            continue
          }
          if (COVER_RANK.half > COVER_RANK[objectCover.cover] && railings.some((w) => segmentsIntersect(line, w))) objectCover = { cover: 'half', source: 'Geländer' }
          for (const { o, def } of blockers) {
            if (segmentHitsRect(line, o.col, o.row, o.w ?? 1, o.h ?? 1) && COVER_RANK[def.cover!] > COVER_RANK[objectCover.cover]) objectCover = { cover: def.cover!, source: def.label }
          }
          if (objectCover.cover === 'none') {
            const k = between.find((k) => segmentHitsRect(line, k.col + CREATURE_INSET, k.row + CREATURE_INSET, k.size - 2 * CREATURE_INSET, k.size - 2 * CREATURE_INSET))
            if (k) objectCover = { cover: 'half', source: k.name }
          }
        }
        const byWalls: Cover | 'none' = blocked >= 4 ? 'total' : blocked === 3 ? 'three_quarters' : blocked >= 1 ? 'half' : 'none'
        const result: CoverResult = COVER_RANK[objectCover.cover] > COVER_RANK[byWalls] ? objectCover : { cover: byWalls, source: byWalls === 'none' ? null : 'Wand' }
        if (COVER_RANK[result.cover] < COVER_RANK[best.cover]) best = result
        if (best.cover === 'none') return best
      }
    }
  return best
}
