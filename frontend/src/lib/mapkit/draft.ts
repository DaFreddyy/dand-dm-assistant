/**
 * Arbeitsfläche für Kartengeneratoren: Untergrund je Feld, Wände als Einheitsstücke, Objekte mit
 * Belegung. Hilft beim Platzieren ohne Überlappung und prüft, ob alles erreichbar bleibt.
 */
import type { Layout, LayoutLabel, LayoutObject } from '@/api/mapkit'
import { OBJECT_BY_ID, TERRAIN_BY_ID, type WallKind } from './catalog'
import { mergeWalls, unitKey } from './edit'

/** Deterministischer Zufall (mulberry32). */
export class Rng {
  private s: number
  constructor(seed: number) {
    this.s = seed >>> 0 || 1
  }
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1))
  }
  chance(p: number): boolean {
    return this.next() < p
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)]
  }
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1))
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
    }
    return arr
  }
}

export type Rect = { c1: number; r1: number; c2: number; r2: number }

/** Wände, die die Erreichbarkeit sperren (Türen und Fallgitter lassen sich öffnen). */
const SOLID = new Set<WallKind>(['wall', 'window'])

export class Draft {
  readonly cols: number
  readonly rows: number
  readonly terrain: (string | null)[]
  readonly walls = new Map<string, WallKind>()
  readonly objects: LayoutObject[] = []
  readonly labels: LayoutLabel[] = []
  /** 1 = Objekt, 2 = frei halten (Wege, Türen) */
  readonly occ: Uint8Array
  readonly R: Rng
  private n = 0

  constructor(cols: number, rows: number, base: string | null, R: Rng) {
    this.cols = cols
    this.rows = rows
    this.terrain = Array(cols * rows).fill(base)
    this.occ = new Uint8Array(cols * rows)
    this.R = R
  }

  inside(c: number, r: number) {
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows
  }
  get(c: number, r: number) {
    return this.inside(c, r) ? this.terrain[r * this.cols + c] : null
  }
  set(c: number, r: number, id: string | null) {
    if (this.inside(c, r)) this.terrain[r * this.cols + c] = id
  }
  fill(rect: Rect, id: string | null) {
    for (let r = rect.r1; r <= rect.r2; r++) for (let c = rect.c1; c <= rect.c2; c++) this.set(c, r, id)
  }
  /** Feld begehbar laut Untergrund (nicht leer, nicht Fels/Abgrund) */
  ground(c: number, r: number) {
    const id = this.get(c, r)
    return !!id && !TERRAIN_BY_ID.get(id)?.blocksMove
  }
  /** begehbar und kein blockierender Gegenstand */
  walkable(c: number, r: number) {
    return this.ground(c, r) && this.occ[r * this.cols + c] !== 3
  }
  reserve(c: number, r: number) {
    if (this.inside(c, r) && this.occ[r * this.cols + c] === 0) this.occ[r * this.cols + c] = 2
  }
  reserveRect(rect: Rect) {
    for (let r = rect.r1; r <= rect.r2; r++) for (let c = rect.c1; c <= rect.c2; c++) this.reserve(c, r)
  }

  // ---------------------------------------------------------------- Wände

  wall(x1: number, y1: number, x2: number, y2: number, kind: WallKind = 'wall', overwrite = true) {
    const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1))
    const sx = Math.sign(x2 - x1)
    const sy = Math.sign(y2 - y1)
    for (let i = 0; i < n; i++) {
      const k = unitKey({ x1: x1 + i * sx, y1: y1 + i * sy, x2: x1 + (i + 1) * sx, y2: y1 + (i + 1) * sy })
      if (overwrite || !this.walls.has(k)) this.walls.set(k, kind)
    }
  }
  /** Raum: Boden + Wände rundum (vorhandene Türen bleiben), Innenwände entfernen */
  room(rect: Rect, floor: string) {
    this.fill(rect, floor)
    const x1 = rect.c1
    const y1 = rect.r1
    const x2 = rect.c2 + 1
    const y2 = rect.r2 + 1
    this.wall(x1, y1, x2, y1, 'wall', false)
    this.wall(x2, y1, x2, y2, 'wall', false)
    this.wall(x1, y2, x2, y2, 'wall', false)
    this.wall(x1, y1, x1, y2, 'wall', false)
    for (const k of [...this.walls.keys()]) {
      const [a, b, c, d] = k.split(',').map(Number)
      const mx = (a + c) / 2
      const my = (b + d) / 2
      if (mx > x1 && mx < x2 && my > y1 && my < y2) this.walls.delete(k)
    }
  }
  /** Tür/Fenster an einer Kante; reserviert die Felder davor und dahinter */
  door(x1: number, y1: number, x2: number, y2: number, kind: WallKind = 'door') {
    this.walls.set(unitKey({ x1, y1, x2, y2 }), kind)
    if (kind === 'window') return
    if (x1 === x2) {
      this.reserve(x1 - 1, y1)
      this.reserve(x1, y1)
    } else {
      this.reserve(x1, y1 - 1)
      this.reserve(x1, y1)
    }
  }
  /** Wände auf allen Kanten zwischen verschiedenen Bereichen (`region` null = kein Boden). */
  autoWalls(region: (c: number, r: number) => number | null, openings: ReadonlyMap<string, WallKind> = new Map()) {
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++) {
        const a = region(c, r)
        if (a === null) continue
        const edges: [number, number, number, number, number, number][] = [
          [c + 1, r, c + 1, r, c + 1, r + 1],
          [c - 1, r, c, r, c, r + 1],
          [c, r + 1, c, r + 1, c + 1, r + 1],
          [c, r - 1, c, r, c + 1, r],
        ]
        for (const [nc, nr, x1, y1, x2, y2] of edges) {
          const b = this.inside(nc, nr) ? region(nc, nr) : null
          if (a === b) continue
          const k = unitKey({ x1, y1, x2, y2 })
          const open = openings.get(k)
          if (open) {
            this.walls.set(k, open)
            this.reserve(c, r)
            if (this.inside(nc, nr)) this.reserve(nc, nr)
          } else if (b === null || !openings.has(k)) this.walls.set(k, 'wall')
        }
      }
  }
  private edgeSolid(c: number, r: number, dc: number, dr: number) {
    const k =
      dc === 1
        ? unitKey({ x1: c + 1, y1: r, x2: c + 1, y2: r + 1 })
        : dc === -1
          ? unitKey({ x1: c, y1: r, x2: c, y2: r + 1 })
          : dr === 1
            ? unitKey({ x1: c, y1: r + 1, x2: c + 1, y2: r + 1 })
            : unitKey({ x1: c, y1: r, x2: c + 1, y2: r })
    const kind = this.walls.get(k)
    return !!kind && SOLID.has(kind)
  }

  // ---------------------------------------------------------------- Objekte

  /** Passt ein Objekt (w×h) frei auf begehbaren Boden ohne Wand mittendurch? */
  fits(c: number, r: number, w: number, h: number, allowReserved = false, on?: readonly string[]) {
    for (let y = r; y < r + h; y++)
      for (let x = c; x < c + w; x++) {
        if (!this.inside(x, y) || !this.ground(x, y)) return false
        if (on && !on.includes(this.get(x, y) ?? '')) return false
        const o = this.occ[y * this.cols + x]
        if (o === 1 || o === 3 || (o === 2 && !allowReserved)) return false
        if (x > c && this.edgeSolid(x - 1, y, 1, 0)) return false
        if (y > r && this.edgeSolid(x, y - 1, 0, 1)) return false
      }
    return true
  }

  /**
   * Objekt setzen. Blockierende Objekte werden wieder entfernt, wenn danach nicht mehr alle
   * begehbaren Felder erreichbar sind (`keepConnected`).
   */
  place(type: string, c: number, r: number, opts: { rot?: number; hidden?: boolean; label?: string; keepConnected?: boolean; allowReserved?: boolean; /** nur auf diesen Untergründen */ on?: readonly string[] } = {}): boolean {
    const def = OBJECT_BY_ID.get(type)
    if (!def) return false
    const rot = opts.rot ?? 0
    const turned = rot === 90 || rot === 270
    const w = turned ? def.h : def.w
    const h = turned ? def.w : def.h
    if (!this.fits(c, r, w, h, opts.allowReserved, opts.on)) return false
    const mark = def.blocksMove ? 3 : 1
    for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) this.occ[y * this.cols + x] = mark
    if (def.blocksMove && opts.keepConnected !== false && !this.connected()) {
      for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) this.occ[y * this.cols + x] = 0
      return false
    }
    this.objects.push({ id: `g${(this.n++).toString(36)}`, type, col: c, row: r, w, h, rot, hidden: opts.hidden ?? def.hidden ?? false, label: opts.label ?? null })
    return true
  }

  /** Objekt irgendwo in einem Bereich platzieren (mehrere Versuche). */
  scatter(type: string, area: Rect, opts: Parameters<Draft['place']>[3] & { tries?: number } = {}): boolean {
    const def = OBJECT_BY_ID.get(type)
    if (!def) return false
    for (let t = 0; t < (opts.tries ?? 25); t++) {
      const rot = opts.rot ?? 0
      const turned = rot === 90 || rot === 270
      const w = turned ? def.h : def.w
      const h = turned ? def.w : def.h
      const c = this.R.int(area.c1, Math.max(area.c1, area.c2 - w + 1))
      const r = this.R.int(area.r1, Math.max(area.r1, area.r2 - h + 1))
      if (this.place(type, c, r, opts)) return true
    }
    return false
  }

  label(c: number, r: number, text: string, dmOnly = true) {
    this.labels.push({ id: `gl${this.labels.length}`, col: c, row: r, text, dm_only: dmOnly })
  }

  // ---------------------------------------------------------------- Prüfungen

  /** Sind alle begehbaren Felder untereinander erreichbar (Türen gelten als offen)? */
  connected(): boolean {
    const { cols, rows } = this
    let start = -1
    let total = 0
    for (let i = 0; i < cols * rows; i++)
      if (this.walkable(i % cols, Math.floor(i / cols))) {
        total++
        if (start < 0) start = i
      }
    if (start < 0) return true
    return this.reachable(start).count === total
  }

  reachable(start: number) {
    const { cols, rows } = this
    const seen = new Uint8Array(cols * rows)
    const stack = [start]
    seen[start] = 1
    let count = 0
    while (stack.length) {
      const i = stack.pop()!
      count++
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
        if (!this.inside(nc, nr)) continue
        const j = nr * cols + nc
        if (seen[j] || !this.walkable(nc, nr) || this.edgeSolid(c, r, dc, dr)) continue
        seen[j] = 1
        stack.push(j)
      }
    }
    return { count, seen }
  }

  toLayout(): Layout {
    const palette: string[] = []
    const index = new Map<string, number>()
    const terrain = this.terrain.map((id) => {
      if (!id) return -1
      let i = index.get(id)
      if (i === undefined) {
        i = palette.length
        palette.push(id)
        index.set(id, i)
      }
      return i
    })
    return { cols: this.cols, rows: this.rows, data: { version: 1, palette, terrain, walls: mergeWalls(this.walls), objects: this.objects, labels: this.labels } }
  }
}

/** Periodenfreies Wertrauschen 0..1 für Flecken (Wasser, hohes Gras). */
export function valueNoise(cols: number, rows: number, R: Rng, scale: number): Float32Array {
  const gw = Math.ceil(cols / scale) + 2
  const gh = Math.ceil(rows / scale) + 2
  const g = Array.from({ length: gw * gh }, () => R.next())
  const out = new Float32Array(cols * rows)
  const smooth = (t: number) => t * t * (3 - 2 * t)
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = c / scale
      const y = r / scale
      const x0 = Math.floor(x)
      const y0 = Math.floor(y)
      const tx = smooth(x - x0)
      const ty = smooth(y - y0)
      const v = (i: number, j: number) => g[(y0 + j) * gw + (x0 + i)]
      out[r * cols + c] = (v(0, 0) * (1 - tx) + v(1, 0) * tx) * (1 - ty) + (v(0, 1) * (1 - tx) + v(1, 1) * tx) * ty
    }
  return out
}
