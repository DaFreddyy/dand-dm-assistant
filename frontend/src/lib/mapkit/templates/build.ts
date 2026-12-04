/**
 * Baukasten für mitgelieferte Kartenvorlagen: Grundriss als Textplan (ein Zeichen je Feld),
 * Wände automatisch zwischen Räumen, Türen/Durchgänge an Feldkanten, Gegenstände an festen Stellen.
 * Alles deterministisch – eine Vorlage sieht immer gleich aus. Schlägt eine Platzierung fehl, wird
 * sie in `problems` vermerkt (Tests verlangen eine leere Liste).
 */
import type { Layout } from '@/api/mapkit'
import type { WallKind } from '../catalog'
import { unitKey } from '../edit'
import { Draft, Rng } from '../draft'

export type TemplateCategory = 'taverne' | 'laden' | 'siedlung' | 'hoehle' | 'dungeon' | 'wildnis' | 'befestigung' | 'besonders'

export const TEMPLATE_CATEGORIES: { key: TemplateCategory; label: string }[] = [
  { key: 'taverne', label: 'Tavernen' },
  { key: 'laden', label: 'Läden' },
  { key: 'siedlung', label: 'Siedlung' },
  { key: 'hoehle', label: 'Höhlen' },
  { key: 'dungeon', label: 'Dungeons' },
  { key: 'wildnis', label: 'Wildnis' },
  { key: 'befestigung', label: 'Befestigung' },
  { key: 'besonders', label: 'Besondere Orte' },
]

export type Ambient = 'bright' | 'dim' | 'dark'

export type MapTemplate = {
  key: string
  name: string
  category: TemplateCategory
  /** eine Zeile: was drin ist */
  hint: string
  cols: number
  rows: number
  /** Nebel beim Anlegen vorschlagen */
  fog: boolean
  ambient: Ambient
  /** baut die Karte; `problems` sammelt fehlgeschlagene Platzierungen */
  build: () => { layout: Layout; problems: string[]; connected: boolean }
  /** weitere Stockwerke (gleiche Größe; level +1 … oben, −1 … unten) */
  floors?: { level: number; name: string; build: () => { layout: Layout; problems: string[]; connected: boolean } }[]
  /** Bauplan (für Tests/Diagnose) */
  __spec?: PlanSpec
  __floorSpecs?: Record<string, PlanSpec>
  /** Teile dürfen getrennt sein (z. B. Insel nur per Boot) */
  disconnected?: boolean
}

/** Untergrund je Zeichen; `room` = Raumnummer (Wände zwischen verschiedenen Räumen und nach außen). */
export type Legend = Record<string, { t: string | null; room?: number }>

/** Gemeinsame Zeichen für draußen und Fels (Vorlagen ergänzen ihre Räume) */
export const BASE_LEGEND: Legend = {
  ' ': { t: null },
  g: { t: 'grass' },
  G: { t: 'tall_grass' },
  d: { t: 'dirt' },
  r: { t: 'road' },
  '=': { t: 'cobblestone' },
  f: { t: 'forest_floor' },
  m: { t: 'mud' },
  s: { t: 'sand' },
  w: { t: 'water_shallow' },
  W: { t: 'water_deep' },
  '#': { t: 'rock_wall' },
  c: { t: 'cave_floor' },
  o: { t: 'moss' },
  x: { t: 'rubble' },
  '~': { t: 'chasm' },
  L: { t: 'lava' },
  '*': { t: 'snow' },
  i: { t: 'ice' },
  p: { t: 'stone_floor' },
  t: { t: 'tiles' },
  h: { t: 'wood_planks' },
  k: { t: 'carpet' },
}

export type Side = 'N' | 'S' | 'E' | 'W'
/** Durchgang an der Kante eines Feldes: Türart oder `open` (keine Wand) */
export type Door = [col: number, row: number, side: Side, kind: WallKind | 'open']

export type Put = [type: string, col: number, row: number, opts?: { rot?: number; hidden?: boolean; label?: string }]

export type PlanSpec = {
  plan: string[]
  legend?: Legend
  doors?: Door[]
  /** zusätzliche Wandzüge (x1, y1, x2, y2 in Feldkanten), z. B. Mauern ohne Raum */
  walls?: [number, number, number, number, WallKind?][]
  objects?: Put[]
  /** Beschriftungen nur für den DM */
  labels?: [col: number, row: number, text: string][]
  /** feine Arbeit nach dem Plan (selten nötig) */
  extra?: (d: Draft, problems: string[]) => void
}

export function edgeKey(c: number, r: number, side: Side): string {
  if (side === 'N') return unitKey({ x1: c, y1: r, x2: c + 1, y2: r })
  if (side === 'S') return unitKey({ x1: c, y1: r + 1, x2: c + 1, y2: r + 1 })
  if (side === 'W') return unitKey({ x1: c, y1: r, x2: c, y2: r + 1 })
  return unitKey({ x1: c + 1, y1: r, x2: c + 1, y2: r + 1 })
}

/** Plan → Draft. Zeilenlänge und Zeichen werden geprüft (Fehler landen in `problems`). */
export function fromPlan(spec: PlanSpec): { draft: Draft; problems: string[] } {
  const problems: string[] = []
  const legend = { ...BASE_LEGEND, ...spec.legend }
  const rows = spec.plan.length
  const cols = spec.plan[0]?.length ?? 0
  const d = new Draft(cols, rows, null, new Rng(11))
  const room = new Int32Array(cols * rows).fill(-1)
  spec.plan.forEach((line, r) => {
    if (line.length !== cols) problems.push(`Zeile ${r}: ${line.length} statt ${cols} Zeichen`)
    for (let c = 0; c < cols; c++) {
      const e = legend[line[c] ?? ' ']
      if (!e) {
        problems.push(`Zeichen „${line[c]}“ in Zeile ${r} unbekannt`)
        continue
      }
      d.set(c, r, e.t)
      if (e.room !== undefined) room[r * cols + c] = e.room
    }
  })
  const openings = new Map<string, WallKind>()
  const open = new Set<string>()
  for (const [c, r, side, kind] of spec.doors ?? []) {
    const k = edgeKey(c, r, side)
    if (kind === 'open') open.add(k)
    else openings.set(k, kind)
  }
  if (room.some((x) => x >= 0)) {
    d.autoWalls((c, r) => (room[r * cols + c] >= 0 ? room[r * cols + c] : null), new Map([...openings, ...[...open].map((k) => [k, 'door_open' as WallKind] as const)]))
  }
  for (const [x1, y1, x2, y2, kind] of spec.walls ?? []) d.wall(x1, y1, x2, y2, kind ?? 'wall')
  // Türen setzen (auch ohne Räume) und Felder davor frei halten
  for (const [c, r, side, kind] of spec.doors ?? []) {
    const k = edgeKey(c, r, side)
    if (kind === 'open') d.walls.delete(k)
    else d.walls.set(k, kind)
    d.reserve(c, r)
    const [nc, nr] = side === 'N' ? [c, r - 1] : side === 'S' ? [c, r + 1] : side === 'W' ? [c - 1, r] : [c + 1, r]
    d.reserve(nc, nr)
  }
  for (const [type, c, r, opts] of spec.objects ?? []) {
    if (!d.place(type, c, r, { ...opts, allowReserved: true, keepConnected: false })) problems.push(`${type} bei ${c},${r} passt nicht`)
  }
  for (const [c, r, text] of spec.labels ?? []) d.label(c, r, text, true)
  spec.extra?.(d, problems)
  return { draft: d, problems }
}

function builder(spec: PlanSpec, ambient: Ambient) {
  let cache: { layout: Layout; problems: string[]; connected: boolean } | null = null
  return () => {
    if (!cache) {
      const { draft, problems } = fromPlan(spec)
      const layout = draft.toLayout()
      layout.data.ambient = ambient
      cache = { layout, problems, connected: draft.connected() }
    }
    return cache
  }
}

export type FloorSpec = { level: number; name: string; ambient?: Ambient; spec: PlanSpec }

/** Vorlage aus einem Plan (plus optional Stockwerke); Layouts werden beim ersten Abruf gebaut. */
export function template(meta: Omit<MapTemplate, 'build' | 'cols' | 'rows' | 'floors'>, spec: PlanSpec, floors: FloorSpec[] = []): MapTemplate {
  return {
    ...meta,
    __spec: spec,
    cols: spec.plan[0]?.length ?? 0,
    rows: spec.plan.length,
    build: builder(spec, meta.ambient),
    __floorSpecs: Object.fromEntries(floors.map((f) => [String(f.level), f.spec])),
    floors: floors.length
      ? floors.map((f) => ({ level: f.level, name: f.name, build: builder(f.spec, f.ambient ?? (f.level < 0 ? 'dark' : meta.ambient)) }))
      : undefined,
  }
}

/**
 * Textplan aus Rechtecken: Grundfläche `fill`, dann Rechtecke [c1, r1, c2, r2, Zeichen] in
 * Reihenfolge (spätere überdecken frühere). Spart Abtippen bei Gebäuden.
 */
export function canvas(cols: number, rows: number, fill: string, rects: [number, number, number, number, string][]): string[] {
  const g = Array.from({ length: rows }, () => Array(cols).fill(fill) as string[])
  for (const [c1, r1, c2, r2, ch] of rects) for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) if (g[r] && c < cols) g[r][c] = ch
  return g.map((row) => row.join(''))
}
